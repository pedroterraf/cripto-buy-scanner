// Solo servidor. Junta precio y balances y mide los criterios estilo Buffett.

import { formatMultiple, formatPctLevel, formatPrice, formatUsdMillions } from "@/lib/format";
import { fetchFredSeries } from "@/lib/fred";
import { fetchCompanyFacts } from "@/lib/sec";
import {
  CRITERIA,
  DCF,
  FAIR_QUALITY,
  GOOD_QUALITY,
  LIMITS,
  MIN_QUALITY_MEASURED,
} from "@/lib/stocks-config";
import type {
  CompanyFacts,
  CriterionResult,
  DatedValue,
  ShareCount,
  StockRow,
  StockVerdict,
} from "@/lib/stocks-types";
import { fetchQuote, fetchWeekly, type Split } from "@/lib/yahoo";

const pct = (value: number, digits = 1) => formatPctLevel(value * 100, digits);
const money = (value: number) => formatUsdMillions(value / 1e6);

type Measure = Omit<CriterionResult, "key">;
const unknown = (detail: string): Measure => ({ status: "unknown", value: "Sin dato", detail });
const notApplicable: Measure = {
  status: "na",
  value: "No aplica",
  detail: "En bancos y aseguradoras este número no se lee igual.",
};
const check = (ok: boolean, value: string, detail: string): Measure => ({
  status: ok ? "pass" : "fail",
  value,
  detail,
});

/** Lleva una cantidad de acciones a la base de hoy según los splits posteriores. */
function adjustShares(count: ShareCount | null, splits: Split[]): number | null {
  if (!count) return null;
  return splits
    .filter((split) => split.date > count.filed)
    .reduce((total, split) => total * split.ratio, count.value);
}

function yearlyGrowth(years: DatedValue[]): number | null {
  const last = years.at(-1);
  const first = years.at(-6) ?? years[0];
  if (!last || !first || first === last || first.value <= 0 || last.value <= 0) return null;
  const span = (Date.parse(last.end) - Date.parse(first.end)) / (365.25 * 86_400_000);
  return span < 2 ? null : Math.pow(last.value / first.value, 1 / span) - 1;
}

/** Caja libre descontada: 5 años al ritmo histórico (con tope), 5 a la mitad, y perpetuidad. */
export function intrinsicTotal(freeCash: number, growth: number): number {
  let cash = freeCash;
  let total = 0;
  for (let year = 1; year <= 10; year += 1) {
    cash *= 1 + (year <= 5 ? growth : growth / 2);
    total += cash / Math.pow(1 + DCF.discount, year);
  }
  const terminal = (cash * (1 + DCF.terminal)) / (DCF.discount - DCF.terminal);
  return total + terminal / Math.pow(1 + DCF.discount, 10);
}

interface Market {
  price: number;
  splits: Split[];
  treasury10y: number | null;
}

export function evaluateStock(facts: CompanyFacts, market: Market) {
  const income = facts.netIncomeTtm?.value ?? null;
  const equity = facts.equity?.value ?? null;
  const revenue = facts.revenueTtm?.value ?? null;
  const shares = adjustShares(facts.shares, market.splits);
  const sharesBefore = adjustShares(facts.sharesBefore, market.splits);
  const marketCap = shares ? shares * market.price : null;
  const capex = facts.capexTtm?.value ?? null;
  const freeCash =
    !facts.financial && facts.cashFlowTtm && capex != null ? facts.cashFlowTtm.value - capex : null;

  const rawGrowth = yearlyGrowth(facts.freeCashYears) ?? yearlyGrowth(facts.netIncomeYears) ?? 0;
  const growth = Math.min(DCF.maxGrowth, Math.max(0, rawGrowth));
  const intrinsicValue =
    freeCash != null && freeCash > 0 && shares ? intrinsicTotal(freeCash, growth) / shares : null;
  const freeCashYield = freeCash != null && marketCap ? freeCash / marketCap : null;

  const measures: Record<string, () => Measure> = {
    roe: () => {
      if (income == null || equity == null) return unknown("Falta la ganancia o el patrimonio.");
      if (equity <= 0) return unknown("Patrimonio negativo: el ROE no tiene sentido.");
      return check(
        income / equity >= LIMITS.roe,
        pct(income / equity),
        money(income) + " de ganancia sobre " + money(equity) + " de patrimonio.",
      );
    },
    "roe-sostenido": () => {
      const years = facts.roeYears;
      if (years.length < LIMITS.roeYears) return unknown("No hay 5 años con patrimonio positivo.");
      const good = years.filter((year) => year.value >= LIMITS.roe).length;
      return check(
        good >= LIMITS.roeYearsNeeded,
        good + " de " + years.length + " años",
        years.map((year) => year.end.slice(0, 4) + ": " + pct(year.value, 0)).join(" · "),
      );
    },
    "margen-bruto": () => {
      if (facts.financial) return notApplicable;
      const gross = facts.grossProfitTtm?.value;
      if (gross == null || !revenue) return unknown("No informa el costo de ventas por separado.");
      return check(
        gross / revenue >= LIMITS.grossMargin,
        pct(gross / revenue),
        money(gross) + " sobre ventas de " + money(revenue) + ".",
      );
    },
    "margen-neto": () => {
      if (income == null || !revenue) return unknown("Faltan las ventas del último año.");
      return check(
        income / revenue >= LIMITS.netMargin,
        pct(income / revenue),
        money(income) + " sobre ventas de " + money(revenue) + ".",
      );
    },
    deuda: () => {
      if (facts.financial) return notApplicable;
      const debt = facts.longTermDebt;
      if (!debt) return unknown("No encontré deuda de largo plazo en el balance: puede que no tenga.");
      if (income == null) return unknown("Falta la ganancia.");
      if (income <= 0) return check(false, "Pierde plata", "Debe " + money(debt.value) + " y no tiene ganancia.");
      const years = debt.value / income;
      return check(
        years <= LIMITS.debtYears,
        years.toLocaleString("es-AR", { maximumFractionDigits: 1 }) + " años",
        "Debe " + money(debt.value) + " y gana " + money(income) + " por año.",
      );
    },
    consistencia: () => {
      const years = facts.netIncomeYears;
      if (years.length < LIMITS.earningsYearsMin || income == null) return unknown("Menos de 5 años de balances.");
      const losses = years.filter((year) => year.value <= 0).length + (income <= 0 ? 1 : 0);
      const first = years[0];
      return check(
        losses === 0 && income > first.value,
        losses
          ? losses + (losses === 1 ? " período" : " períodos") + " en rojo"
          : income > first.value
            ? years.length + " años en verde"
            : "Sin crecer",
        "Ganaba " + money(first.value) + " en " + first.end.slice(0, 4) + "; ahora " + money(income) + ".",
      );
    },
    capex: () => {
      if (facts.financial) return notApplicable;
      if (capex == null || income == null) return unknown("No informa la inversión en equipos.");
      if (income <= 0) return check(false, "Pierde plata", "Invierte " + money(capex) + " sin ganancia.");
      return check(
        capex / income <= LIMITS.capexShare,
        pct(capex / income, 0),
        "Invierte " + money(capex) + " y gana " + money(income) + ".",
      );
    },
    recompras: () => {
      if (!shares || !sharesBefore) return unknown("Falta la cantidad de acciones de hace 5 años.");
      const change = shares / sharesBefore - 1;
      return check(
        change < 0,
        (change > 0 ? "+" : "") + pct(change),
        "Cambio en la cantidad de acciones en unos 5 años, ajustado por splits.",
      );
    },
    rendimiento: () => {
      if (facts.financial) return notApplicable;
      if (freeCashYield == null) return unknown("Falta la caja libre o la cantidad de acciones.");
      if (market.treasury10y == null) return unknown("No pude leer la tasa del Tesoro.");
      return check(
        freeCashYield * 100 >= market.treasury10y,
        pct(freeCashYield, 2),
        "El Tesoro a 10 años paga " + formatPctLevel(market.treasury10y) + ".",
      );
    },
    "margen-seguridad": () => {
      if (facts.financial) return notApplicable;
      if (freeCash == null || !shares) return unknown("Falta la caja libre o la cantidad de acciones.");
      if (intrinsicValue == null) return check(false, "Quema caja", "Sin caja libre no hay valor que estimar.");
      const gap = market.price / intrinsicValue - 1;
      return check(
        gap <= -LIMITS.marginOfSafety,
        pct(Math.abs(gap), 0) + (gap < 0 ? " abajo" : " arriba"),
        "Valor estimado US$ " + formatPrice(intrinsicValue, 2) + ", creciendo " + pct(growth, 0) + " anual.",
      );
    },
  };

  const criteria: CriterionResult[] = CRITERIA.map(({ key }) => ({ key, ...measures[key]() }));
  return {
    criteria,
    passed: criteria.filter((item) => item.status === "pass").length,
    measured: criteria.filter((item) => item.status === "pass" || item.status === "fail").length,
    verdict: verdictOf(criteria),
    marketCapM: marketCap == null ? null : marketCap / 1e6,
    pe: marketCap && income && income > 0 ? marketCap / income : null,
    freeCashYield,
    intrinsicValue,
    growthUsed: intrinsicValue == null ? null : growth,
  };
}

function verdictOf(criteria: CriterionResult[]): StockVerdict {
  const count = (group: string, statuses: string[]) =>
    criteria.filter(
      (item, index) => CRITERIA[index].group === group && statuses.includes(item.status),
    ).length;
  const measured = count("calidad", ["pass", "fail"]);
  if (measured < MIN_QUALITY_MEASURED) return "sin-datos";
  const quality = count("calidad", ["pass"]) / measured;
  if (quality < FAIR_QUALITY) return "floja";
  if (quality < GOOD_QUALITY) return "regular";
  // Sin los dos criterios de precio no se puede decir si está cara o barata.
  if (count("precio", ["pass", "fail"]) < 2) return "sin-datos";
  const cheap = count("precio", ["pass"]);
  return cheap === 2 ? "oportunidad" : cheap === 1 ? "buena-justa" : "buena-cara";
}

async function fetchTreasury10y(): Promise<number | null> {
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) return null;
  const start = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
  const series = await fetchFredSeries("DGS10", apiKey, start);
  return series.points.at(-1)?.value ?? null;
}

export async function buildStock(ticker: string): Promise<StockRow> {
  const [facts, quote, weekly, treasury10y] = await Promise.all([
    fetchCompanyFacts(ticker),
    fetchQuote(ticker),
    fetchWeekly(ticker),
    fetchTreasury10y(),
  ]);
  let ath = quote.dayHigh;
  let athDate = quote.at.slice(0, 10);
  for (const candle of weekly.candles) {
    if (candle.high > ath) {
      ath = candle.high;
      athDate = candle.time;
    }
  }
  return {
    ticker,
    name: facts.name,
    industry: facts.industry,
    price: quote.price,
    changePct: quote.changePct,
    priceAt: quote.at,
    ath,
    athDate,
    drawdown: quote.price / ath - 1,
    asOf: facts.asOf,
    treasury10y,
    ...evaluateStock(facts, { price: quote.price, splits: weekly.splits, treasury10y }),
  };
}

/** "brk.b" → "BRK-B"; null si no parece un ticker. */
export function normalizeTicker(raw: string): string | null {
  const ticker = raw.trim().toUpperCase().replace(".", "-");
  return /^[A-Z]{1,5}(-[A-Z]{1,2})?$/.test(ticker) ? ticker : null;
}
