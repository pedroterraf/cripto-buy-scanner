// Solo servidor. Baja y resume los balances oficiales de la SEC (XBRL company
// facts). Solo importa tipos: scripts/update-facts.mjs lo corre directo con Node.

import type { CompanyFacts, DatedValue, ShareCount } from "@/lib/stocks-types";

const DAY_MS = 86_400_000;
/** Más viejo que esto, el balance no describe a la empresa de hoy. */
const MAX_AGE_DAYS = 400;
/** La SEC pide que los servidores se identifiquen con un contacto. */
const HEADERS = { "User-Agent": process.env.SEC_USER_AGENT || "stock-fundamentals-viewer" };

interface Fact {
  start?: string;
  end: string;
  val: number;
  filed: string;
  form: string;
}

type FactTable = Record<string, { units: Record<string, Fact[]> }>;

/** La empresa no existe o no presenta balances que se puedan leer. */
export class StockNotFoundError extends Error {}

const TAGS = {
  revenue: [
    "Revenues",
    // Bancos y tarjetas: va antes que las comisiones, que son solo una parte.
    "RevenuesNetOfInterestExpense",
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "RevenueFromContractWithCustomerIncludingAssessedTax",
    "SalesRevenueNet",
  ],
  cost: ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"],
  gross: ["GrossProfit"],
  operatingIncome: ["OperatingIncomeLoss"],
  netIncome: ["NetIncomeLoss", "ProfitLoss"],
  cashFlow: [
    "NetCashProvidedByUsedInOperatingActivities",
    "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
  ],
  capex: [
    "PaymentsToAcquirePropertyPlantAndEquipment",
    "PaymentsToAcquireProductiveAssets",
    // Petroleras: va antes que "Other", que en ellas es solo una parte chica.
    "PaymentsToAcquireOilAndGasPropertyAndEquipment",
    "PaymentsToAcquireOtherPropertyPlantAndEquipment",
  ],
  equity: [
    "StockholdersEquity",
    "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
  ],
  debt: [
    "LongTermDebt",
    "LongTermDebtNoncurrent",
    "LongTermDebtAndCapitalLeaseObligations",
    "LongTermNotesPayable",
  ],
  assets: ["Assets"],
  cash: [
    "CashAndCashEquivalentsAtCarryingValue",
    "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
    "CashAndDueFromBanks",
  ],
  shortInvestments: [
    "ShortTermInvestments",
    "MarketableSecuritiesCurrent",
    "DebtSecuritiesCurrent",
    "AvailableForSaleSecuritiesDebtSecuritiesCurrent",
    "AvailableForSaleSecuritiesCurrent",
    "OtherShortTermInvestments",
  ],
  shares: ["WeightedAverageNumberOfDilutedSharesOutstanding"],
} as const;

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

function span(fact: Fact): number {
  return fact.start ? daysBetween(fact.start, fact.end) : 0;
}

/**
 * Un dato por período: si se volvió a presentar, vale lo último. Solo 10-K y
 * 10-Q: la convocatoria a asamblea (DEF 14A) repite cifras anuales y taparía
 * las del balance.
 */
function readTag(table: FactTable, tag: string, unit: string): Fact[] {
  const periods = new Map<string, Fact>();
  for (const fact of table[tag]?.units[unit] ?? []) {
    if (!Number.isFinite(fact.val) || !/^10-[KQ]/.test(fact.form)) continue;
    const key = (fact.start ?? "") + "|" + fact.end;
    const known = periods.get(key);
    if (!known || fact.filed >= known.filed) periods.set(key, fact);
  }
  return [...periods.values()].sort((a, b) => a.end.localeCompare(b.end));
}

const isYear = (days: number) => days >= 350 && days <= 380;

/**
 * Últimos 12 meses. Si no hay un período de un año que cierre en la última
 * fecha: año fiscal anterior + acumulado de este año − mismo acumulado del año
 * pasado.
 */
export function trailingYear(facts: Fact[]): DatedValue | null {
  const flows = facts.filter((fact) => fact.start);
  const end = flows.at(-1)?.end;
  if (!end) return null;
  const latest = flows.filter((fact) => fact.end === end);
  const direct = latest.find((fact) => isYear(span(fact)));
  if (direct) return { end, value: direct.val };

  const accumulated = latest.reduce((a, b) => (span(b) > span(a) ? b : a));
  const year = flows.find(
    (fact) =>
      isYear(span(fact)) && Math.abs(daysBetween(fact.end, accumulated.start as string)) <= 7,
  );
  const before = flows.find(
    (fact) =>
      Math.abs(span(fact) - span(accumulated)) <= 8 &&
      Math.abs(daysBetween(fact.end, end) - 365) <= 10,
  );
  if (!year || !before) return null;
  return { end, value: year.val + accumulated.val - before.val };
}

/** Entre los rubros posibles gana el más actualizado; a igual fecha, el primero. */
function newest<T extends DatedValue>(values: Array<T | null>): T | null {
  let best: T | null = null;
  for (const value of values) {
    if (value && (!best || value.end > best.end)) best = value;
  }
  return best;
}

function sameMeasure(facts: Fact[], others: Fact[]): boolean {
  const shared = facts.findLast((fact) => others.some((other) => other.start === fact.start && other.end === fact.end));
  const other = shared && others.find((item) => item.start === shared.start && item.end === shared.end);
  return Boolean(shared && other && Math.abs(shared.val - other.val) <= Math.abs(shared.val) * 0.01);
}

function ttm(table: FactTable, tags: readonly string[]): DatedValue | null {
  const series = tags.map((tag) => readTag(table, tag, "USD"));
  return newest(
    series.map((facts) => {
      const value = trailingYear(facts);
      if (value) return value;
      // Cambió de rubro a mitad de camino (Cummins, 2026): el año sale del
      // anterior, si los dos dicen lo mismo en el último período que comparten.
      const previous = series.find((other) => other !== facts && sameMeasure(facts, other));
      return previous
        ? trailingYear([...previous.filter((fact) => isYear(span(fact))), ...facts].sort((a, b) => a.end.localeCompare(b.end)))
        : null;
    }),
  );
}

/** Años fiscales de los 10-K, completando con el rubro siguiente si cambió. */
function fiscalYears(table: FactTable, tags: readonly string[], unit = "USD"): Fact[] {
  const years = new Map<string, Fact>();
  for (const tag of tags) {
    for (const fact of readTag(table, tag, unit)) {
      if (!fact.form.startsWith("10-K") || !isYear(span(fact)) || years.has(fact.end)) continue;
      years.set(fact.end, fact);
    }
  }
  return [...years.values()].sort((a, b) => a.end.localeCompare(b.end));
}

function balances(table: FactTable, tags: readonly string[]): DatedValue[] {
  const dates = new Map<string, number>();
  for (const tag of tags) {
    for (const fact of readTag(table, tag, "USD")) {
      if (!fact.start && !dates.has(fact.end)) dates.set(fact.end, fact.val);
    }
  }
  return [...dates]
    .map(([end, value]) => ({ end, value }))
    .sort((a, b) => a.end.localeCompare(b.end));
}

/** "Cash on hand": caja más inversiones que vencen en el año. */
function readCash(table: FactTable, yearEnds: string[], asOf: string): DatedValue[] {
  const joined = new Map(
    balances(table, ["CashCashEquivalentsAndShortTermInvestments"]).map((item) => [item.end, item.value]),
  );
  const base = new Map(balances(table, TAGS.cash).map((item) => [item.end, item.value]));
  // Cada empresa usa un rubro u otro, y a veces dos para lo mismo: vale el mayor.
  const investments = new Map<string, number>();
  for (const tag of TAGS.shortInvestments) {
    for (const { end, value } of balances(table, [tag])) {
      investments.set(end, Math.max(value, investments.get(end) ?? 0));
    }
  }
  return [...new Set([...yearEnds, asOf])].sort().flatMap((end) => {
    const cash = base.get(end);
    const value = Math.max(joined.get(end) ?? 0, cash == null ? 0 : cash + (investments.get(end) ?? 0));
    return value > 0 ? [{ end, value }] : [];
  });
}

function readDebt(table: FactTable, asOf: string): DatedValue | null {
  const options = TAGS.debt.map((tag) => {
    const last = readTag(table, tag, "USD").at(-1);
    if (!last) return null;
    // "Noncurrent" deja afuera lo que vence este año.
    const current =
      tag === "LongTermDebtNoncurrent"
        ? readTag(table, "LongTermDebtCurrent", "USD").find((fact) => fact.end === last.end)
        : null;
    return { end: last.end, value: last.val + (current?.val ?? 0) };
  });
  const debt = newest(options);
  // Un dato viejo no dice nada de la deuda de hoy.
  return debt && daysBetween(debt.end, asOf) <= 200 ? debt : null;
}

function readShares(table: FactTable): { now: ShareCount | null; before: ShareCount | null } {
  const toCount = (fact: Fact): ShareCount => ({
    end: fact.end,
    value: fact.val,
    filed: fact.filed,
  });
  const facts = readTag(table, TAGS.shares[0], "shares").filter((fact) => fact.val > 0);
  const end = facts.at(-1)?.end;
  if (!end) return { now: null, before: null };
  const now = facts
    .filter((fact) => fact.end === end)
    .reduce((a, b) => (span(b) < span(a) ? b : a));
  const before = fiscalYears(table, TAGS.shares, "shares").find((fact) => {
    const age = daysBetween(fact.end, end);
    return age >= 1640 && age <= 2010;
  });
  return { now: toCount(now), before: before ? toCount(before) : null };
}

export function summarize(
  table: FactTable,
  meta: { name: string; industry: string; financial: boolean },
): CompanyFacts {
  const netIncomeTtm = ttm(table, TAGS.netIncome);
  if (!netIncomeTtm) {
    throw new StockNotFoundError(
      "No presenta balances trimestrales de EE.UU. (10-K y 10-Q): puede ser un ETF, una empresa extranjera o una que cambió de registro hace poco.",
    );
  }
  const asOf = netIncomeTtm.end;
  if (daysBetween(asOf, new Date().toISOString()) > MAX_AGE_DAYS) {
    throw new StockNotFoundError("El último balance que pude leer es de " + asOf + ": es muy viejo para evaluarla.");
  }
  /** Los flujos se comparan entre sí: tienen que ser del mismo cierre. */
  const same = (value: DatedValue | null) => (value?.end === asOf ? value : null);

  const revenueTtm = same(ttm(table, TAGS.revenue));
  const costTtm = same(ttm(table, TAGS.cost));
  const grossProfitTtm =
    same(ttm(table, TAGS.gross)) ??
    (revenueTtm && costTtm ? { end: asOf, value: revenueTtm.value - costTtm.value } : null);

  const equityAll = balances(table, TAGS.equity);
  const equityAt = new Map(equityAll.map((item) => [item.end, item.value]));
  const equityNow = equityAll.at(-1) ?? null;
  const assets = balances(table, TAGS.assets).find((item) => item.end === equityNow?.end);
  const incomeYears = fiscalYears(table, TAGS.netIncome);
  const cashYears = fiscalYears(table, TAGS.cashFlow);
  const capexAt = new Map(fiscalYears(table, TAGS.capex).map((fact) => [fact.end, fact.val]));
  const shares = readShares(table);

  /** Si falta el último año fiscal, la serie es vieja: mejor sin dato. */
  const recent = (years: DatedValue[]) => {
    const last = years.at(-1);
    return last && daysBetween(last.end, asOf) <= 400 ? years : [];
  };

  return {
    ...meta,
    asOf,
    revenueTtm,
    grossProfitTtm,
    operatingIncomeTtm: same(ttm(table, TAGS.operatingIncome)),
    netIncomeTtm,
    cashFlowTtm: same(ttm(table, TAGS.cashFlow)),
    capexTtm: same(ttm(table, TAGS.capex)),
    equity: equityNow,
    longTermDebt: readDebt(table, asOf),
    liabilities:
      assets && equityNow ? { end: assets.end, value: assets.value - equityNow.value } : null,
    shares: shares.now,
    sharesBefore: shares.before,
    revenueYears: recent(
      fiscalYears(table, TAGS.revenue).map((fact) => ({ end: fact.end, value: fact.val })),
    ).slice(-10),
    cash: readCash(table, incomeYears.slice(-10).map((fact) => fact.end), asOf),
    netIncomeYears: recent(
      incomeYears.map((fact) => ({ end: fact.end, value: fact.val })),
    ).slice(-10),
    freeCashYears: recent(
      cashYears
        .filter((fact) => capexAt.has(fact.end))
        .map((fact) => ({ end: fact.end, value: fact.val - (capexAt.get(fact.end) as number) })),
    ).slice(-6),
    roeYears: recent(
      incomeYears
        .filter((fact) => (equityAt.get(fact.end) ?? 0) > 0)
        .map((fact) => ({ end: fact.end, value: fact.val / (equityAt.get(fact.end) as number) })),
    ).slice(-5),
  };
}

/** La SEC no atiende a este servidor (403) o hay demasiados pedidos (429). */
export class SecBlockedError extends Error {}

export async function secJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, headers: HEADERS });
  if (response.status === 404) throw new StockNotFoundError("La SEC no tiene balances de esta empresa.");
  if (response.status === 403 || response.status === 429) {
    throw new SecBlockedError("SEC " + response.status);
  }
  if (!response.ok) throw new Error("SEC " + response.status);
  return (await response.json()) as T;
}

export const TICKERS_URL = "https://www.sec.gov/files/company_tickers.json";
export type TickerList = Record<string, { cik_str: number; ticker: string }>;

export function cikOf(list: TickerList, ticker: string): string {
  const found = Object.values(list).find((item) => item.ticker === ticker);
  if (!found) throw new StockNotFoundError("No encontré " + ticker + " entre las empresas de la SEC.");
  return String(found.cik_str).padStart(10, "0");
}

/** Varios MB por empresa: el que llama guarda solo el resumen. */
export async function downloadFacts(cik: string): Promise<CompanyFacts> {
  const init: RequestInit = { cache: "no-store" };
  const [facts, profile] = await Promise.all([
    secJson<{ entityName: string; facts: Record<string, FactTable> }>(
      "https://data.sec.gov/api/xbrl/companyfacts/CIK" + cik + ".json",
      init,
    ),
    secJson<{ name: string; sic: string; sicDescription: string }>(
      "https://data.sec.gov/submissions/CIK" + cik + ".json",
      init,
    ),
  ]);
  const sic = Number(profile.sic);
  return summarize(facts.facts["us-gaap"] ?? {}, {
    name: facts.entityName || profile.name,
    industry: profile.sicDescription ?? "",
    financial: sic >= 6000 && sic < 6500,
  });
}
