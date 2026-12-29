// Solo servidor. Junta precio y balances y mide los criterios estilo Buffett.

import { formatMultiple, formatPctLevel, formatPrice, formatUsdMillions } from "@/lib/format";
import { fetchFinviz } from "@/lib/finviz";
import type { FinvizFacts } from "@/lib/finviz-parse";
import { fetchFredSeries } from "@/lib/fred";
import { fetchCompanyFacts } from "@/lib/sec";
import {
  CORE_KEYS,
  CRITERIA,
  DCF,
  FAIR_QUALITY,
  GOOD_QUALITY,
  HOLDS_CUSTOMER_CASH,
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
import { trendOf } from "@/lib/stocks-trend";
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

function rising(years: DatedValue[], now: DatedValue | null, mustBePositive = false): Measure {
  const trend = trendOf(years, now);
  if (!trend) return unknown("No hay al menos 3 años de datos para comparar.");
  const { latest, before } = trend;
  const ok = trend.rising && (!mustBePositive || latest.value > 0);
  const change = before.value > 0 && latest.value > 0 ? latest.value / before.value - 1 : null;
  return check(
    ok,
    change == null ? (ok ? "Sube" : latest.value <= 0 ? "Pierde plata" : "No sube") : (change > 0 ? "+" : "") + pct(change, 0),
    "De " + money(before.value) + " en " + before.end.slice(0, 4) + " a " + money(latest.value) + " ahora." +
      (!ok && change != null && change > 0 ? " Pero en los últimos años dejó de crecer." : ""),
  );
}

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
  finviz: FinvizFacts;
  customerCash?: boolean;
}

export function evaluateStock(facts: CompanyFacts, market: Market) {
  const income = facts.netIncomeTtm?.value ?? null;
  const equity = facts.equity?.value ?? null;
  const revenue = facts.revenueTtm?.value ?? null;
  // Las extranjeras no informan cuántas acciones cotizan en EE.UU.
  // Alguna las carga mal en la SEC (McDonald's, en millones): ahí también vale Finviz.
  const reported = adjustShares(facts.shares, market.splits);
  const listed = market.finviz.shares ?? null;
  const shares =
    reported && (!listed || (reported / listed > 0.5 && reported / listed < 2)) ? reported : (listed ?? reported);
  const sharesBefore = adjustShares(facts.sharesBefore, market.splits);
  const marketCap = shares ? shares * market.price : null;
  const capex = facts.capexTtm?.value ?? null;
  const freeCash =
    !facts.financial && !market.customerCash && facts.cashFlowTtm && capex != null ? facts.cashFlowTtm.value - capex : null;

  const rawGrowth = yearlyGrowth(facts.freeCashYears) ?? yearlyGrowth(facts.netIncomeYears) ?? 0;
  const growth = Math.min(DCF.maxGrowth, Math.max(0, rawGrowth));
  const intrinsicValue =
    freeCash != null && freeCash > 0 && shares ? intrinsicTotal(freeCash, growth) / shares : null;
  const freeCashYield = freeCash != null && marketCap ? freeCash / marketCap : null;

  const measures: Record<string, () => Measure> = {
    tamano: () => {
      if (marketCap == null) return unknown("Falta la cantidad de acciones.");
      return check(marketCap / 1e6 >= LIMITS.marketCapM, money(marketCap), "Precio por cantidad de acciones.");
    },
    "deuda-patrimonio": () => {
      if (equity != null && equity <= 0) return check(false, "Patrimonio negativo", "Debe más de lo que tiene.");
      const ratio = (value: number, detail: string) =>
        check(value <= LIMITS.debtToEquity, value.toLocaleString("es-AR", { maximumFractionDigits: 2 }), detail);
      if (market.finviz.debtToEquity != null) return ratio(market.finviz.debtToEquity, "Deuda total sobre patrimonio, según Finviz.");
      if (equity != null && facts.longTermDebt) {
        return ratio(facts.longTermDebt.value / equity, "Deuda de largo plazo sobre patrimonio, según la SEC.");
      }
      return unknown("No encontré la deuda.");
    },
    institucionales: () => {
      const held = market.finviz.institutional;
      if (held == null) return unknown("No pude leer cuánto tienen las instituciones.");
      return check(held >= LIMITS.institutional, formatPctLevel(held, 0), "Parte de las acciones en manos de fondos, según Finviz.");
    },
    ventas: () => rising(facts.revenueYears, facts.revenueTtm),
    ganancia: () => rising(facts.netIncomeYears, facts.netIncomeTtm, true),
    caja: () => rising(facts.cash, null),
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
      if (gross == null || !revenue) {
        // El margen bruto nunca es menor que el operativo: si ese ya alcanza, cumple.
        const operating = facts.operatingIncomeTtm?.value;
        if (operating != null && revenue && operating / revenue >= LIMITS.grossMargin) {
          return check(
            true,
            "Más de " + pct(operating / revenue, 0),
            "No informa el costo de ventas, pero el margen operativo ya da eso y el bruto no puede ser menor.",
          );
        }
        return unknown("No informa el costo de ventas por separado.");
      }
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
      if (!debt) {
        // La deuda nunca supera al pasivo total: si ese ya se paga a tiempo, cumple.
        const owed = facts.liabilities?.value;
        if (owed != null && income != null && income > 0 && owed / income <= LIMITS.debtYears) {
          return check(
            true,
            "Menos de " + (owed / income).toLocaleString("es-AR", { maximumFractionDigits: 1 }) + " años",
            "No informa deuda de largo plazo. Todo lo que debe, " + money(owed) + ", ya entra en ese plazo.",
          );
        }
        return unknown("No encontré deuda de largo plazo en el balance: puede que no tenga.");
      }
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
      if (!reported || !sharesBefore) return unknown("Falta la cantidad de acciones de hace 5 años.");
      const change = reported / sharesBefore - 1;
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
  const extra = criteria.filter((item) => !CORE_KEYS.includes(item.key));
  return {
    criteria,
    passed: extra.filter((item) => item.status === "pass").length,
    measured: extra.filter((item) => item.status === "pass" || item.status === "fail").length,
    verdict: verdictOf(criteria, facts.source === "Yahoo"),
    marketCapM: marketCap == null ? null : marketCap / 1e6,
    pe: marketCap && income && income > 0 ? marketCap / income : null,
    freeCashYield,
    intrinsicValue,
    growthUsed: intrinsicValue == null ? null : growth,
  };
}

/** `partial`: faltan criterios por la fuente, no por la empresa. Si podrían cambiar el veredicto, no hay veredicto. */
function verdictOf(criteria: CriterionResult[], partial: boolean): StockVerdict {
  const count = (group: string, statuses: string[]) =>
    criteria.filter(
      (item, index) => CRITERIA[index].group === group && statuses.includes(item.status),
    ).length;
  const measured = count("calidad", ["pass", "fail"]);
  if (measured < MIN_QUALITY_MEASURED) return "sin-datos";
  const passed = count("calidad", ["pass"]);
  const missing = partial ? count("calidad", ["unknown"]) : 0;
  const level = (value: number) => (value < FAIR_QUALITY ? 0 : value < GOOD_QUALITY ? 1 : 2);
  const total = measured + missing;
  if (level(passed / total) !== level((passed + missing) / total)) return "sin-datos";
  const quality = passed / measured;
  if (quality < FAIR_QUALITY) return "floja";
  if (quality < GOOD_QUALITY) return "regular";
  // Sin los dos criterios de precio no se puede decir si está cara o barata.
  if (count("precio", ["pass", "fail"]) < 2) return "sin-datos";
  const cheap = count("precio", ["pass"]);
  return cheap === 2 ? "oportunidad" : cheap === 1 ? "buena-justa" : "buena-cara";
}

/** Si FRED falla un momento, sirve la última tasa: cambia una vez por día. */
let lastTreasury: number | null = null;

async function fetchTreasury10y(): Promise<number | null> {
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) return null;
  const start = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const value = (await fetchFredSeries("DGS10", apiKey, start)).points.at(-1)?.value;
    if (value != null) {
      lastTreasury = value;
      break;
    }
  }
  return lastTreasury;
}

export async function buildStock(ticker: string): Promise<StockRow> {
  const [facts, quote, weekly, treasury10y, finviz] = await Promise.all([
    fetchCompanyFacts(ticker),
    fetchQuote(ticker),
    fetchWeekly(ticker),
    fetchTreasury10y(),
    fetchFinviz(ticker),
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
    source: facts.source ?? "SEC",
    treasury10y,
    ...evaluateStock(facts, { price: quote.price, splits: weekly.splits, treasury10y, finviz, customerCash: HOLDS_CUSTOMER_CASH.includes(ticker) }),
  };
}

/** "brk.b" → "BRK-B"; null si no parece un ticker. */
export function normalizeTicker(raw: string): string | null {
  const ticker = raw.trim().toUpperCase().replace(".", "-");
  return /^[A-Z]{1,5}(-[A-Z]{1,2})?$/.test(ticker) ? ticker : null;
}
