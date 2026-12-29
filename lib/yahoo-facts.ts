// Solo servidor. Balances según Yahoo Finance: el plan B cuando la SEC no
// atiende a este servidor, y la única fuente para las extranjeras (20-F).
// Trae el último trimestre, pero solo 4 años de historia.

import { StockNotFoundError } from "@/lib/sec-facts";
import type { CompanyFacts, DatedValue, StockMatch } from "@/lib/stocks-types";

const TIMESERIES_URL =
  "https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/";
const SEARCH_URL = "https://query1.finance.yahoo.com/v1/finance/search?newsCount=0&quotesCount=10&q=";
const CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart/";

/** NASDAQ, NYSE y NYSE American. Afuera quedan otros países y el mercado informal. */
const US_EXCHANGES = ["NMS", "NGM", "NCM", "NYQ", "ASE"];

const ANNUAL = [
  "OperatingRevenue",
  "NetIncome",
  "StockholdersEquity",
  "OperatingCashFlow",
  "CapitalExpenditure",
  "CashAndCashEquivalents",
  "CashCashEquivalentsAndShortTermInvestments",
];
const TRAILING = [
  "OperatingRevenue",
  "NetIncome",
  "GrossProfit",
  "OperatingIncome",
  "OperatingCashFlow",
  "CapitalExpenditure",
];
const QUARTERLY = [
  "StockholdersEquity",
  "LongTermDebt",
  "TotalLiabilitiesNetMinorityInterest",
  "CashAndCashEquivalents",
  "CashCashEquivalentsAndShortTermInvestments",
];

interface YahooPoint {
  asOfDate: string;
  currencyCode: string;
  reportedValue: { raw: number };
}

interface YahooQuote {
  symbol: string;
  longname?: string;
  shortname?: string;
  quoteType: string;
  exchange: string;
  sector?: string;
  industry?: string;
}

async function yahooJson<T>(url: string, revalidate: number): Promise<T> {
  const response = await fetch(url, {
    next: { revalidate },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("Yahoo " + response.status);
  return (await response.json()) as T;
}

/** Solo respuestas con resultados: Yahoo a veces devuelve vacío lo que un segundo después encuentra. */
const searches = new Map<string, YahooQuote[]>();

async function searchQuotes(query: string): Promise<YahooQuote[]> {
  const known = searches.get(query);
  if (known) return known;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(SEARCH_URL + encodeURIComponent(query), {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error("Yahoo " + response.status);
    const quotes = ((await response.json()) as { quotes?: YahooQuote[] }).quotes ?? [];
    if (quotes.length) {
      if (searches.size > 500) searches.clear();
      searches.set(query, quotes);
      return quotes;
    }
  }
  return [];
}

/** Busca por ticker o por nombre entre las acciones que cotizan en EE.UU. */
export async function searchStocks(query: string): Promise<StockMatch[]> {
  // Yahoo escribe BRK-B, no BRK.B.
  let quotes = await searchQuotes(query.replace(/^([a-z]{1,5})\.([a-z])$/i, "$1-$2"));
  // "mercado libre" no aparece, "mercadolibre" sí.
  if (!quotes.length && query.includes(" ")) quotes = await searchQuotes(query.replaceAll(" ", ""));
  return quotes
    .filter((quote) => quote.quoteType === "EQUITY" && US_EXCHANGES.includes(quote.exchange))
    .map((quote) => ({
      ticker: quote.symbol,
      name: quote.longname ?? quote.shortname ?? quote.symbol,
    }));
}

/**
 * Pasa a dólares con el cambio del mes de cada balance. Con el de hoy para todo,
 * la inflación de una moneda como el peso parecería crecimiento.
 */
async function toDollars(currency: string): Promise<(value: number, date: string) => number> {
  if (currency === "USD") return (value) => value;
  const body = await yahooJson<{
    chart: {
      result: Array<{ timestamp?: number[]; indicators: { quote: Array<{ close?: Array<number | null> }> } }> | null;
    };
  }>(CHART_URL + currency + "=X?range=10y&interval=1mo", 12 * 60 * 60);
  const chart = body.chart.result?.[0];
  const closes = chart?.indicators.quote[0]?.close ?? [];
  const rates = (chart?.timestamp ?? []).flatMap((seconds, index) => {
    const rate = closes[index];
    return rate ? [{ month: new Date(seconds * 1000).toISOString().slice(0, 7), rate }] : [];
  });
  if (!rates.length) throw new Error("Yahoo: sin cambio para " + currency);
  return (value, date) => {
    const month = date.slice(0, 7);
    return value / (rates.findLast((item) => item.month <= month) ?? rates[0]).rate;
  };
}

export async function downloadYahooFacts(ticker: string): Promise<CompanyFacts> {
  const types = [
    ...ANNUAL.map((name) => "annual" + name),
    ...TRAILING.map((name) => "trailing" + name),
    ...QUARTERLY.map((name) => "quarterly" + name),
  ];
  // period2 fijo por día: la URL es la clave de la caché.
  const today = Math.ceil(Date.now() / 86_400_000) * 86_400;
  const [quotes, body] = await Promise.all([
    searchQuotes(ticker),
    yahooJson<{ timeseries: { result?: Array<Record<string, unknown> & { meta: { type: string[] } }> } }>(
      TIMESERIES_URL +
        encodeURIComponent(ticker) +
        "?type=" +
        types.join(",") +
        "&period1=1262304000&period2=" +
        today,
      3 * 60 * 60,
    ),
  ]);
  const profile = quotes.find((quote) => quote.symbol === ticker);
  if (profile && profile.quoteType !== "EQUITY") {
    throw new StockNotFoundError(ticker + " no es una empresa (puede ser un ETF): no tiene balances para evaluar.");
  }

  const raw = new Map<string, YahooPoint[]>();
  for (const item of body.timeseries.result ?? []) {
    const type = item.meta.type[0];
    const points = ((item[type] as Array<YahooPoint | null> | undefined) ?? [])
      .filter((point): point is YahooPoint => Number.isFinite(point?.reportedValue?.raw))
      .sort((a, b) => a.asOfDate.localeCompare(b.asOfDate));
    if (points.length) raw.set(type, points);
  }
  const income = raw.get("trailingNetIncome")?.at(-1);
  if (!income) throw new StockNotFoundError("No encontré balances de " + ticker + ". Revisá que el ticker esté bien.");

  const dollars = await toDollars(income.currencyCode);
  const series = (type: string): DatedValue[] =>
    (raw.get(type) ?? []).map((point) => ({ end: point.asOfDate, value: dollars(point.reportedValue.raw, point.asOfDate) }));
  const asOf = income.asOfDate;
  /** Los flujos se comparan entre sí: tienen que ser del mismo cierre. */
  const trailing = (name: string) => series("trailing" + name).find((item) => item.end === asOf) ?? null;
  const latest = (name: string) => series("quarterly" + name).at(-1) ?? null;
  const cash = (period: string) => {
    const joined = series(period + "CashCashEquivalentsAndShortTermInvestments");
    return joined.length ? joined : series(period + "CashAndCashEquivalents");
  };

  const incomeYears = series("annualNetIncome");
  const equityAt = new Map(series("annualStockholdersEquity").map((item) => [item.end, item.value]));
  const capexAt = new Map(series("annualCapitalExpenditure").map((item) => [item.end, item.value]));
  const capex = trailing("CapitalExpenditure");
  const cashNow = cash("quarterly").at(-1);
  const cashYears = cash("annual");

  return {
    name: profile?.longname ?? profile?.shortname ?? ticker,
    industry: profile?.industry ?? "",
    financial: /bank|insurance|capital markets|mortgage|asset management/i.test(profile?.industry ?? ""),
    source: "Yahoo",
    asOf,
    revenueTtm: trailing("OperatingRevenue"),
    grossProfitTtm: trailing("GrossProfit"),
    operatingIncomeTtm: trailing("OperatingIncome"),
    netIncomeTtm: trailing("NetIncome"),
    cashFlowTtm: trailing("OperatingCashFlow"),
    // Yahoo la da en negativo.
    capexTtm: capex && { end: capex.end, value: Math.abs(capex.value) },
    equity: latest("StockholdersEquity"),
    longTermDebt: latest("LongTermDebt"),
    liabilities: latest("TotalLiabilitiesNetMinorityInterest"),
    // Yahoo cuenta acciones locales, no las que cotizan en EE.UU. (1 YPF = 10
    // locales), y no avisa cuándo difieren: la cantidad sale de Finviz.
    shares: null,
    sharesBefore: null,
    revenueYears: series("annualOperatingRevenue"),
    netIncomeYears: incomeYears,
    cash: cashNow && cashNow.end > (cashYears.at(-1)?.end ?? "") ? [...cashYears, cashNow] : cashYears,
    freeCashYears: series("annualOperatingCashFlow")
      .filter((item) => capexAt.has(item.end))
      .map((item) => ({ end: item.end, value: item.value - Math.abs(capexAt.get(item.end) as number) })),
    roeYears: incomeYears
      .filter((item) => (equityAt.get(item.end) ?? 0) > 0)
      .map((item) => ({ end: item.end, value: item.value / (equityAt.get(item.end) as number) })),
  };
}

/** Rubro según Yahoo, en inglés. */
export async function fetchIndustry(ticker: string): Promise<{ sector: string | null; industry: string | null } | null> {
  const quote = (await searchQuotes(ticker)).find((item) => item.symbol === ticker);
  return quote ? { sector: quote.sector ?? null, industry: quote.industry ?? null } : null;
}

export interface CashReturned {
  asOf: string;
  netIncome: number;
  dividends: number | null;
  buybacks: number | null;
  investment: number | null;
}

/** Lo que ganó y lo que devolvió a los accionistas en 12 meses, en dólares. */
export async function fetchCashReturned(ticker: string): Promise<CashReturned | null> {
  const names = ["NetIncome", "CashDividendsPaid", "CommonStockDividendPaid", "RepurchaseOfCapitalStock", "CapitalExpenditure"];
  const today = Math.ceil(Date.now() / 86_400_000) * 86_400;
  const body = await yahooJson<{ timeseries: { result?: Array<Record<string, unknown> & { meta: { type: string[] } }> } }>(
    TIMESERIES_URL +
      encodeURIComponent(ticker) +
      "?type=" +
      names.map((name) => "trailing" + name).join(",") +
      "&period1=1262304000&period2=" +
      today,
    3 * 60 * 60,
  );
  const latest = new Map<string, YahooPoint>();
  for (const item of body.timeseries.result ?? []) {
    const points = ((item[item.meta.type[0]] as Array<YahooPoint | null> | undefined) ?? []).filter(
      (point): point is YahooPoint => Number.isFinite(point?.reportedValue?.raw),
    );
    const last = points.sort((a, b) => a.asOfDate.localeCompare(b.asOfDate)).at(-1);
    if (last) latest.set(item.meta.type[0], last);
  }
  const income = latest.get("trailingNetIncome");
  if (!income) return null;
  const dollars = await toDollars(income.currencyCode);
  /** Solo si es del mismo cierre. Las salidas de plata vienen en negativo. */
  const paid = (name: string) => {
    const point = latest.get("trailing" + name);
    return point?.asOfDate === income.asOfDate ? Math.abs(dollars(point.reportedValue.raw, point.asOfDate)) : null;
  };
  return {
    asOf: income.asOfDate,
    netIncome: dollars(income.reportedValue.raw, income.asOfDate),
    dividends: paid("CashDividendsPaid") ?? paid("CommonStockDividendPaid"),
    buybacks: paid("RepurchaseOfCapitalStock"),
    investment: paid("CapitalExpenditure"),
  };
}

const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** ¿Las dos fuentes cuentan lo mismo en los años que comparten? */
function agree(saved: DatedValue[], fresh: DatedValue[]): boolean {
  const pairs = fresh.flatMap((item) => {
    const same = saved.find((other) => daysApart(other.end, item.end) <= 10);
    return same ? [[same.value, item.value]] : [];
  });
  const last = pairs.at(-1);
  return Boolean(last && Math.abs(last[1] - last[0]) <= Math.abs(last[0]) * 0.05);
}

/** Suma los cierres posteriores al último guardado. */
function extend(saved: DatedValue[], fresh: DatedValue[], keep: number): DatedValue[] {
  const last = saved.at(-1)?.end;
  if (!last) return saved;
  return [...saved, ...fresh.filter((item) => item.end > last && daysApart(item.end, last) > 10)].slice(-keep);
}

/**
 * Historia larga de la SEC con el trimestre nuevo de Yahoo. Si no hay nada más
 * nuevo o las dos fuentes no miden igual, queda lo de la SEC entero: mezclar
 * definiciones inventaría subas y bajas.
 */
export function withLatestQuarter(saved: CompanyFacts, fresh: CompanyFacts): CompanyFacts {
  if (fresh.asOf <= saved.asOf || daysApart(fresh.asOf, saved.asOf) <= 10) return saved;
  if (!fresh.revenueTtm || !fresh.equity || !fresh.cash.length) return saved;
  if (!agree(saved.revenueYears, fresh.revenueYears) || !agree(saved.netIncomeYears, fresh.netIncomeYears)) {
    return saved;
  }
  const cashNow = fresh.cash.at(-1) as DatedValue;
  const cashYears = agree(saved.cash, fresh.cash)
    ? [
        // El último guardado puede ser un trimestre: solo quedan los cierres de año.
        ...saved.cash.filter((item) => saved.netIncomeYears.some((year) => year.end === item.end)),
        ...fresh.cash.filter(
          (item) =>
            item.end > (saved.netIncomeYears.at(-1)?.end ?? "") &&
            (item === cashNow || fresh.netIncomeYears.some((year) => year.end === item.end)),
        ),
      ]
    : saved.cash;
  return {
    ...saved,
    source: "SEC y Yahoo",
    asOf: fresh.asOf,
    revenueTtm: fresh.revenueTtm,
    grossProfitTtm: saved.grossProfitTtm && fresh.grossProfitTtm,
    operatingIncomeTtm: fresh.operatingIncomeTtm,
    netIncomeTtm: fresh.netIncomeTtm,
    cashFlowTtm: fresh.cashFlowTtm,
    capexTtm: fresh.capexTtm,
    equity: fresh.equity,
    longTermDebt: fresh.longTermDebt ?? saved.longTermDebt,
    liabilities: fresh.liabilities ?? saved.liabilities,
    revenueYears: extend(saved.revenueYears, fresh.revenueYears, 10),
    netIncomeYears: extend(saved.netIncomeYears, fresh.netIncomeYears, 10),
    cash: cashYears,
    freeCashYears: extend(saved.freeCashYears, fresh.freeCashYears, 6),
    roeYears: extend(saved.roeYears, fresh.roeYears, 5),
  };
}
