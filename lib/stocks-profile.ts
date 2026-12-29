// Solo servidor. Ficha de la empresa: rubro, qué hace, cómo le fue en las
// crisis y qué hace con lo que gana.

import { fetchDescription, fetchFinviz } from "@/lib/finviz";
import { aboutOf } from "@/lib/stocks-about";
import { sectorOf } from "@/lib/stocks-sectors";
import type { CrisisFall, StockPayout, StockProfile } from "@/lib/stocks-types";
import type { Candle } from "@/lib/types";
import { fetchCashReturned, fetchIndustry, type CashReturned } from "@/lib/yahoo-facts";
import { fetchQuote, fetchWeekly, type Dividend } from "@/lib/yahoo";

const DAY_MS = 86_400_000;

/** `market`: caída del S&P 500 de punta a punta, con máximos y mínimos del día. */
const CRISES = [
  { label: "Crisis de 2008", from: "2007-10-01", to: "2009-03-31", market: -0.58 },
  { label: "Pandemia de 2020", from: "2020-02-01", to: "2020-04-05", market: -0.35 },
] as const;

/** La peor caída dentro de cada crisis. Sin dato si todavía no cotizaba. */
function crisisFalls(candles: Candle[]): CrisisFall[] {
  return CRISES.flatMap(({ label, from, to, market }) => {
    if (!candles.length || candles[0].time > from) return [];
    let peak = 0;
    let fall = 0;
    for (const candle of candles) {
      if (candle.time < from || candle.time > to) continue;
      if (peak) fall = Math.min(fall, candle.low / peak - 1);
      peak = Math.max(peak, candle.high);
    }
    return peak ? [{ label, fall, market }] : [];
  });
}

/** Años seguidos con al menos un pago, contando desde el último año cerrado. */
function yearsPaying(dividends: Dividend[], now: Date): number {
  const years = new Set(dividends.map((item) => Number(item.date.slice(0, 4))));
  let count = 0;
  for (let year = now.getUTCFullYear() - 1; years.has(year); year -= 1) count += 1;
  return count;
}

/** Menos que esto de la ganancia no es una política de recompra. */
const MIN_BUYBACK_SHARE = 0.02;
/** Un pago de más del triple que el habitual es extraordinario. */
const SPECIAL_TIMES = 3;

function payoutOf(dividends: Dividend[], price: number, cash: CashReturned | null, checked: number | null): StockPayout {
  const now = new Date();
  const since = new Date(now.getTime() - 365 * DAY_MS).toISOString().slice(0, 10);
  const lastYear = dividends.filter((item) => item.date > since);
  const usual = lastYear.map((item) => item.amount).sort((a, b) => a - b)[Math.floor((lastYear.length - 1) / 2)] ?? 0;
  const regular = lastYear.filter((item) => item.amount <= usual * SPECIAL_TIMES);
  const total = (items: Dividend[]) => items.reduce((sum, item) => sum + item.amount, 0);
  // Yahoo saltea pagos cuando la acción cambió de mercado (AstraZeneca). Si
  // Finviz cuenta más, vale Finviz.
  const incomplete = checked != null && checked > total(lastYear) * 1.05;
  const perShare = incomplete ? checked : total(regular);
  const buybacks = cash?.buybacks ?? null;
  const base = {
    dividendYield: perShare / price,
    dividendPerShare: perShare,
    specialPerShare: incomplete ? 0 : total(lastYear) - perShare,
    incomplete,
    paymentsPerYear: regular.length,
    yearsPaying: yearsPaying(dividends, now),
    lastDividend: dividends.at(-1)?.date ?? null,
    asOf: cash?.asOf ?? null,
    netIncome: cash?.netIncome ?? null,
    dividends: cash?.dividends ?? null,
    buybacks,
    investment: cash?.investment ?? null,
  };
  if (!cash) return { ...base, policy: perShare > 0 ? "dividendos" : null };
  const buysBack = buybacks != null && buybacks > Math.abs(cash.netIncome) * MIN_BUYBACK_SHARE;
  // Las que cotizan hace poco en EE.UU. (SK Hynix) pueden pagar solo en su país.
  const pays = perShare > 0 || (cash.dividends ?? 0) > Math.abs(cash.netIncome) * 0.005;
  return { ...base, policy: pays && buysBack ? "ambas" : pays ? "dividendos" : buysBack ? "recompras" : "ninguna" };
}

export async function buildProfile(ticker: string): Promise<StockProfile> {
  const about = aboutOf(ticker);
  // Cada parte se muestra sola: que falle una no tapa las otras.
  const [names, weekly, quote, cash, finviz, english] = await Promise.all([
    fetchIndustry(ticker).catch(() => null),
    fetchWeekly(ticker).catch(() => null),
    fetchQuote(ticker).catch(() => null),
    fetchCashReturned(ticker).catch(() => null),
    fetchFinviz(ticker).catch(() => null),
    about ? null : fetchDescription(ticker).catch(() => null),
  ]);
  return {
    ...sectorOf(ticker, names?.sector ?? null, names?.industry ?? null),
    about: about ?? english,
    aboutLanguage: about ? "es" : "en",
    crises: weekly ? crisisFalls(weekly.candles) : [],
    payout: weekly && quote ? payoutOf(weekly.dividends, quote.price, cash, finviz?.dividends ?? null) : null,
  };
}
