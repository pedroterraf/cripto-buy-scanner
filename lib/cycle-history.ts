// Solo servidor. Mide los ciclos de halving sobre el precio diario de BTC desde
// 2010 (Coin Metrics) en vez de fechas cargadas a mano, y suma MVRV, precio
// realizado y el índice de miedo y codicia.

import {
  COINMETRICS_BTC_URL,
  CYCLE_HISTORY_REVALIDATE_SECONDS,
  CYCLE_SPARK_START,
  FEAR_GREED_REVALIDATE_SECONDS,
  FEAR_GREED_URL,
  HALVING_DATES,
  MODEL_FROM_HALVING,
  PRE_HIGH_DAYS,
  RALLY_LOOKBACK_DAYS,
  TOP_SEARCH_DAYS,
} from "@/lib/cycle-config";
import type { CycleAnchor, CycleHistoryPayload, CycleRecord, SparkPoint } from "@/lib/types";

const DAY_MS = 86_400_000;

interface Day {
  date: string;
  price: number;
  mvrv: number | null;
}

const FNG_LABEL: Record<string, string> = {
  "Extreme Fear": "Miedo extremo",
  Fear: "Miedo",
  Neutral: "Neutral",
  Greed: "Codicia",
  "Extreme Greed": "Codicia extrema",
};

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

async function fetchDays(): Promise<Day[]> {
  const response = await fetch(COINMETRICS_BTC_URL, {
    next: { revalidate: CYCLE_HISTORY_REVALIDATE_SECONDS },
  });
  if (!response.ok) throw new Error("Coin Metrics " + response.status);
  const body = (await response.json()) as { data?: Record<string, unknown>[] };
  const out: Day[] = [];
  for (const row of body.data ?? []) {
    const price = Number(row.PriceUSD);
    if (typeof row.time !== "string" || !Number.isFinite(price) || price <= 0) continue;
    const mvrv = Number(row.CapMVRVCur);
    out.push({
      date: row.time.slice(0, 10),
      price,
      mvrv: Number.isFinite(mvrv) && mvrv > 0 ? mvrv : null,
    });
  }
  return out;
}

interface FngDay {
  date: string;
  value: number;
  label: string;
}

/** Del más viejo al más nuevo. */
async function fetchFearGreed(): Promise<FngDay[]> {
  const response = await fetch(FEAR_GREED_URL, {
    next: { revalidate: FEAR_GREED_REVALIDATE_SECONDS },
  });
  if (!response.ok) throw new Error("alternative.me " + response.status);
  const body = (await response.json()) as { data?: Record<string, unknown>[] };
  const out: FngDay[] = [];
  for (const row of body.data ?? []) {
    const value = Number(row.value);
    const stamp = Number(row.timestamp);
    if (!Number.isFinite(value) || !Number.isFinite(stamp)) continue;
    const classification = String(row.value_classification ?? "");
    out.push({
      date: new Date(stamp * 1000).toISOString().slice(0, 10),
      value,
      label: FNG_LABEL[classification] ?? classification,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Mayor (o menor) cierre con `from < fecha ≤ to` (o `from ≤ fecha ≤ to`). */
function extreme(
  days: Day[],
  from: string,
  to: string,
  pick: "max" | "min",
  includeFrom = true,
): Day | null {
  let best: Day | null = null;
  for (const day of days) {
    if (day.date < from || (!includeFrom && day.date === from)) continue;
    if (day.date > to) break;
    if (!best || (pick === "max" ? day.price > best.price : day.price < best.price)) best = day;
  }
  return best;
}

function measureCycles(days: Day[], fngByDate: Map<string, number>): CycleRecord[] {
  const today = days[days.length - 1].date;
  const anchor = (day: Day): CycleAnchor => ({
    date: day.date,
    price: round(day.price, 2),
    mvrv: day.mvrv == null ? null : round(day.mvrv, 3),
    fng: fngByDate.get(day.date) ?? null,
  });

  const cycles: CycleRecord[] = [];
  let prevTop: Day | null = null;
  let prevBottom: Day | null = null;
  for (let i = 0; i < HALVING_DATES.length; i += 1) {
    const halving = HALVING_DATES[i];
    if (halving > today) break;
    const nextHalving = HALVING_DATES[i + 1] ?? null;
    const closed = nextHalving != null && nextHalving <= today;

    // Techo: el mayor cierre hasta 750 días después del halving (o el próximo halving).
    const topLimit = [addDays(halving, TOP_SEARCH_DAYS), nextHalving ?? today, today].sort()[0];
    const top = extreme(days, halving, topLimit, "max", false);
    if (!top) break;
    // Piso: el menor cierre entre el techo y el próximo halving.
    const bottom = closed ? extreme(days, top.date, nextHalving, "min") : null;

    const preHigh = extreme(days, addDays(halving, -PRE_HIGH_DAYS), halving, "max");
    if (!preHigh) break;
    const rallyStart =
      extreme(days, addDays(halving, -RALLY_LOOKBACK_DAYS), preHigh.date, "min") ?? preHigh;

    // Máximo histórico a romper: el techo anterior (o, en el primer ciclo, el
    // mayor cierre antes del halving) y el máximo pre-halving.
    const athBefore = prevTop ?? extreme(days, days[0].date, halving, "max");
    const level = Math.max(athBefore?.price ?? 0, preHigh.price);
    const breakout = days.find((day) => day.date > halving && day.price > level) ?? null;

    cycles.push({
      halving,
      prevBottom: prevBottom ? anchor(prevBottom) : null,
      rallyStart: anchor(rallyStart),
      preHigh: anchor(preHigh),
      breakout: breakout && breakout.date <= top.date ? anchor(breakout) : null,
      top: anchor(top),
      bottom: bottom ? anchor(bottom) : null,
      bearDays: bottom ? daysBetween(top.date, bottom.date) : null,
      drawdown: bottom ? round(1 - bottom.price / top.price, 4) : null,
      topMultiple: prevTop ? round(top.price / prevTop.price, 3) : null,
      inModel: halving >= MODEL_FROM_HALVING,
    });
    prevTop = top;
    prevBottom = bottom;
  }
  return cycles;
}

/**
 * Cada bear cae menos y cada techo multiplica menos al anterior. El rango del
 * próximo va de seguir esa tendencia a repetir el último.
 */
function project(cycles: CycleRecord[]): CycleHistoryPayload["projection"] {
  const drawdowns = cycles.filter((c) => c.drawdown != null).map((c) => c.drawdown as number);
  const multiples = cycles.filter((c) => c.topMultiple != null).map((c) => c.topMultiple as number);

  let drawdown: CycleHistoryPayload["projection"]["drawdown"] = null;
  if (drawdowns.length >= 2) {
    const last = drawdowns[drawdowns.length - 1];
    const prev = drawdowns[drawdowns.length - 2];
    const trend = Math.min(last, last + (last - prev));
    drawdown = { shallow: round(trend, 3), deep: round(last, 3) };
  }

  // El múltiplo se achica geométricamente: (último − 1)² / (anterior − 1) es el
  // excedente si la proporción se mantiene.
  let topMultiple: CycleHistoryPayload["projection"]["topMultiple"] = null;
  if (multiples.length >= 2) {
    const last = multiples[multiples.length - 1];
    const prev = multiples[multiples.length - 2];
    const low = prev > 1 && last > 1 ? 1 + (last - 1) ** 2 / (prev - 1) : last;
    topMultiple = { low: round(Math.min(low, last), 3), high: round(last, 3) };
  }
  return { drawdown, topMultiple };
}

/** Una muestra por semana, contando desde el último día hacia atrás. */
function weekly<T extends { date: string }>(rows: T[], from: string, value: (row: T) => number | null): SparkPoint[] {
  const out: SparkPoint[] = [];
  for (let i = rows.length - 1; i >= 0; i -= 7) {
    const row = rows[i];
    if (row.date < from) break;
    const v = value(row);
    if (v != null) out.push({ time: row.date, value: round(v, 3) });
  }
  return out.reverse();
}

/** Nunca tira: lo que falla queda en `failed`. */
export async function buildCycleHistory(): Promise<CycleHistoryPayload> {
  const [daysResult, fngResult] = await Promise.allSettled([fetchDays(), fetchFearGreed()]);
  const failed: string[] = [];
  const days = daysResult.status === "fulfilled" ? daysResult.value : [];
  const fng = fngResult.status === "fulfilled" ? fngResult.value : [];
  if (daysResult.status === "rejected" || !days.length) failed.push("Coin Metrics");
  if (fngResult.status === "rejected" || !fng.length) failed.push("Miedo y codicia");

  const fngByDate = new Map(fng.map((row) => [row.date, row.value]));
  const cycles = days.length ? measureCycles(days, fngByDate) : [];

  let mvrv: CycleHistoryPayload["mvrv"] = null;
  const lastWithMvrv = [...days].reverse().find((day) => day.mvrv != null);
  if (lastWithMvrv?.mvrv) {
    mvrv = {
      date: lastWithMvrv.date,
      value: round(lastWithMvrv.mvrv, 3),
      price: round(lastWithMvrv.price, 2),
      realizedPrice: round(lastWithMvrv.price / lastWithMvrv.mvrv, 0),
      spark: weekly(days, CYCLE_SPARK_START, (day) => day.mvrv),
    };
  }

  let fearGreed: CycleHistoryPayload["fearGreed"] = null;
  const lastFng = fng[fng.length - 1];
  if (lastFng) {
    const recent = fng.slice(-7);
    fearGreed = {
      date: lastFng.date,
      value: lastFng.value,
      label: lastFng.label,
      avg7: round(recent.reduce((sum, row) => sum + row.value, 0) / recent.length, 1),
      spark: weekly(fng, CYCLE_SPARK_START, (row) => row.value),
    };
  }

  return {
    asOf: days.length ? days[days.length - 1].date : null,
    cycles,
    projection: project(cycles),
    mvrv,
    fearGreed,
    failed,
  };
}
