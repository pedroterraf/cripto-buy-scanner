// Modelo del ciclo de halving de BTC. Puro: recibe las velas semanales de BTC y la
// altura de bloque y devuelve fases (pasadas y proyectadas), ventanas de compra y
// venta y dónde está hoy. Las proyecciones salen de cómo se comportaron los
// ciclos desde 2016 medidos desde su halving: con la historia de /api/ciclo
// (medida sobre el precio diario) o, si no llegó, con los anclajes de respaldo.

import {
  BEAR_DRAWDOWN_RANGE,
  BLOCK_MINUTES,
  BOTTOM_CONFIRM_BOUNCE,
  BOTTOM_CONFIRM_WEEKS,
  CURRENT_HALVING,
  CYCLE_PHASES,
  HALVING_INTERVAL_BLOCKS,
  NEXT_HALVING_FALLBACK,
  PAST_CYCLES,
  TOP_MULTIPLE_RANGE,
  type CyclePhaseKey,
  type PastCycle,
} from "@/lib/cycle-config";
import type { Candle, CycleHistoryPayload, CycleRecord } from "@/lib/types";

const DAY_MS = 86_400_000;
/** El bear 2013–2015 duró 406 días: suma a la muestra de duraciones del bear. */
const OLDER_BEAR_DAYS = 406;

export interface CycleBand {
  key: CyclePhaseKey;
  start: string;
  end: string;
  projected: boolean;
}

export interface DateWindow {
  from: string;
  to: string;
  mid: string;
}

export interface PriceRange {
  low: number;
  high: number;
}

export interface CycleModel {
  /** Halvings para las líneas verticales. */
  halvings: { date: string; projected: boolean }[];
  nextHalving: string;
  /** Bloques que faltan; null si se usó la fecha de respaldo. */
  blocksLeft: number | null;
  bands: CycleBand[];
  current: {
    key: CyclePhaseKey;
    start: string;
    end: string;
    projected: boolean;
    daysIn: number;
    daysLeft: number;
  } | null;
  top: { date: string; price: number };
  /** Mínimo desde el techo. */
  low: {
    date: string;
    price: number;
    drawdown: number;
    weeksSince: number;
    confirmed: boolean;
  } | null;
  /** Cuándo debería estar el piso por tiempo (techo + 363–406 días). */
  bottomWindow: DateWindow;
  bottomPrice: PriceRange;
  next: {
    rallyStart: DateWindow;
    preHigh: DateWindow;
    breakout: DateWindow;
    top: DateWindow;
    topPrice: PriceRange;
    nextBottom: DateWindow;
  };
  sma200w: {
    value: number;
    /** Cierre / SMA 200 semanal. */
    multiple: number;
    /** Cuánto se estiró sobre la SMA en techos y pisos medidos. */
    marks: { label: string; date: string; multiple: number }[];
  } | null;
  lastClose: number | null;
  /** "datos": anclajes medidos sobre el precio diario; "respaldo": los cargados a mano. */
  source: "datos" | "respaldo";
  /** Rangos usados en la proyección, para los textos. */
  ranges: {
    bearDays: { min: number; max: number };
    topDays: { min: number; max: number };
    /** Caída del techo al piso, positiva. */
    drawdown: { shallow: number; deep: number };
    topMultiple: { low: number; high: number };
  };
  /** Días por tramo en cada ciclo, para la tabla de "cómo se calcula". */
  history: {
    halving: string;
    rallyStart: number;
    preHigh: number;
    breakout: number;
    top: number;
    bear: number | null;
    dates: { rallyStart: string; preHigh: string; breakout: string; top: string; bottom: string | null };
    topPrice: number;
    drawdown: number | null;
    topMvrv: number | null;
    bottomMvrv: number | null;
  }[];
}

/** Los ciclos de la historia medida, en la forma de los anclajes de respaldo. */
function cyclesFromHistory(history: CycleHistoryPayload | null): CycleRecord[] | null {
  if (!history) return null;
  const cycles = history.cycles.filter((cycle) => cycle.inModel && cycle.prevBottom && cycle.breakout);
  return cycles.length >= 2 ? cycles : null;
}

function toPastCycle(record: CycleRecord): PastCycle {
  return {
    halving: record.halving,
    prevBottom: { date: record.prevBottom!.date, price: record.prevBottom!.price },
    rallyStart: record.rallyStart.date,
    preHigh: { date: record.preHigh.date, price: record.preHigh.price },
    breakout: record.breakout!.date,
    top: { date: record.top.date, price: record.top.price },
    bottom: record.bottom ? { date: record.bottom.date, price: record.bottom.price } : { date: "", price: 0 },
  };
}

function ms(iso: string): number {
  return Date.parse(iso + "T00:00:00Z");
}

function iso(value: number): string {
  return new Date(value).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  return iso(ms(date) + Math.round(days) * DAY_MS);
}

function daysBetween(from: string, to: string): number {
  return Math.round((ms(to) - ms(from)) / DAY_MS);
}

function windowFrom(anchor: string, offsets: number[]): DateWindow {
  const min = Math.min(...offsets);
  const max = Math.max(...offsets);
  const mean = offsets.reduce((sum, value) => sum + value, 0) / offsets.length;
  return { from: addDays(anchor, min), to: addDays(anchor, max), mid: addDays(anchor, mean) };
}

/** Estima el próximo halving por altura de bloque, a 10 minutos por bloque. */
export function estimateNextHalving(
  tipHeight: number | null,
  now: Date,
): { date: string; blocksLeft: number | null } {
  if (tipHeight == null || !Number.isFinite(tipHeight)) {
    return { date: NEXT_HALVING_FALLBACK, blocksLeft: null };
  }
  const next = (Math.floor(tipHeight / HALVING_INTERVAL_BLOCKS) + 1) * HALVING_INTERVAL_BLOCKS;
  const blocksLeft = next - tipHeight;
  const at = now.getTime() + blocksLeft * BLOCK_MINUTES * 60_000;
  return { date: iso(at), blocksLeft };
}

function sma200Series(candles: Candle[]): Map<string, number> {
  const out = new Map<string, number>();
  let sum = 0;
  for (let i = 0; i < candles.length; i += 1) {
    sum += candles[i].close;
    if (i >= 200) sum -= candles[i - 200].close;
    if (i >= 199) out.set(candles[i].time, sum / 200);
  }
  return out;
}

/** Vela semanal que contiene la fecha (la última que arranca antes o ese día). */
function candleAt(candles: Candle[], date: string): Candle | null {
  let found: Candle | null = null;
  for (const candle of candles) {
    if (candle.time > date) break;
    found = candle;
  }
  return found;
}

export function buildCycleModel(
  btcWeekly: Candle[],
  tipHeight: number | null,
  history: CycleHistoryPayload | null = null,
  now: Date = new Date(),
): CycleModel {
  const today = iso(now.getTime());
  const { date: nextHalving, blocksLeft } = estimateNextHalving(tipHeight, now);
  const records = cyclesFromHistory(history);
  const source: CycleModel["source"] = records ? "datos" : "respaldo";
  const cycles = records ? records.map(toPastCycle) : PAST_CYCLES;
  const closed = cycles.filter((cycle) => cycle.bottom.date);
  const current = cycles[cycles.length - 1];
  const currentHalving = records ? current.halving : CURRENT_HALVING;

  // Techo del ciclo en curso: el máximo semanal después del halving, si hay datos.
  let top = current.top;
  const afterHalving = btcWeekly.filter((candle) => candle.time >= currentHalving);
  if (afterHalving.length) {
    const best = afterHalving.reduce((a, b) => (b.high > a.high ? b : a));
    if (best.high >= top.price) top = { date: best.time, price: best.high };
  }

  // Mínimo desde el techo.
  const afterTop = btcWeekly.filter((candle) => candle.time > top.date);
  let low: CycleModel["low"] = null;
  if (afterTop.length) {
    const lowIndex = afterTop.reduce(
      (best, candle, index) => (candle.low < afterTop[best].low ? index : best),
      0,
    );
    const lowCandle = afterTop[lowIndex];
    const weeksSince = afterTop.length - 1 - lowIndex;
    const lastClose = afterTop[afterTop.length - 1].close;
    low = {
      date: lowCandle.time,
      price: lowCandle.low,
      drawdown: lowCandle.low / top.price - 1,
      weeksSince,
      confirmed:
        weeksSince >= BOTTOM_CONFIRM_WEEKS &&
        lastClose >= lowCandle.low * (1 + BOTTOM_CONFIRM_BOUNCE),
    };
  }

  // Duración del bear: todos los ciclos cerrados medidos (2012 incluido).
  const measuredBears = (history?.cycles ?? [])
    .map((cycle) => cycle.bearDays)
    .filter((days): days is number => days != null);
  const offsets = {
    rallyStart: cycles.map((c) => daysBetween(c.halving, c.rallyStart)),
    preHigh: cycles.map((c) => daysBetween(c.halving, c.preHigh.date)),
    breakout: cycles.map((c) => daysBetween(c.halving, c.breakout)),
    top: cycles.map((c) => daysBetween(c.halving, c === current ? top.date : c.top.date)),
    bear:
      records && measuredBears.length
        ? measuredBears
        : [...closed.map((c) => daysBetween(c.top.date, c.bottom.date)), OLDER_BEAR_DAYS],
  };
  const drawdownRange = (records && history?.projection.drawdown) || BEAR_DRAWDOWN_RANGE;
  const multipleRange = (records && history?.projection.topMultiple) || TOP_MULTIPLE_RANGE;

  const bottomWindow = windowFrom(top.date, offsets.bear);
  const bottomPrice = {
    low: top.price * (1 - drawdownRange.deep),
    high: top.price * (1 - drawdownRange.shallow),
  };

  // Piso que usamos para dibujar: el confirmado, o el mínimo real si ya cayó
  // dentro o después de la ventana, o el medio de la ventana.
  const bottomDate =
    low && (low.confirmed || low.date >= bottomWindow.from) ? low.date : bottomWindow.mid;

  const next = {
    rallyStart: windowFrom(nextHalving, offsets.rallyStart),
    preHigh: windowFrom(nextHalving, offsets.preHigh),
    breakout: windowFrom(nextHalving, offsets.breakout),
    top: windowFrom(nextHalving, offsets.top),
    topPrice: { low: top.price * multipleRange.low, high: top.price * multipleRange.high },
    nextBottom: { from: "", to: "", mid: "" } as DateWindow,
  };
  next.nextBottom = windowFrom(next.top.mid, offsets.bear);

  const bands: CycleBand[] = [];
  for (const cycle of cycles) {
    const isCurrent = cycle === current;
    const cycleTop = isCurrent ? top.date : cycle.top.date;
    bands.push(
      { key: "acumulacion", start: cycle.prevBottom.date, end: cycle.rallyStart, projected: false },
      { key: "rally", start: cycle.rallyStart, end: cycle.preHigh.date, projected: false },
      { key: "retroceso", start: cycle.preHigh.date, end: cycle.halving, projected: false },
      { key: "reacumulacion", start: cycle.halving, end: cycle.breakout, projected: false },
      { key: "parabolico", start: cycle.breakout, end: cycleTop, projected: false },
      {
        key: "bear",
        start: cycleTop,
        end: isCurrent ? bottomDate : cycle.bottom.date,
        projected: isCurrent && !(low?.confirmed ?? false),
      },
    );
  }
  bands.push(
    { key: "acumulacion", start: bottomDate, end: next.rallyStart.mid, projected: true },
    { key: "rally", start: next.rallyStart.mid, end: next.preHigh.mid, projected: true },
    { key: "retroceso", start: next.preHigh.mid, end: nextHalving, projected: true },
    { key: "reacumulacion", start: nextHalving, end: next.breakout.mid, projected: true },
    { key: "parabolico", start: next.breakout.mid, end: next.top.mid, projected: true },
    { key: "bear", start: next.top.mid, end: next.nextBottom.mid, projected: true },
  );

  // Fase de hoy: la banda que contiene la fecha. Si el piso no está confirmado y
  // la ventana ya pasó, seguimos en bear hasta que se confirme.
  let currentBand = bands.find((band) => band.start <= today && today < band.end) ?? null;
  if (currentBand && low && !low.confirmed && currentBand.key === "acumulacion" && currentBand.projected) {
    const bear = bands.find((band) => band.key === "bear" && band.start === top.date) ?? null;
    if (bear) currentBand = { ...bear, end: today };
  }

  let sma200w: CycleModel["sma200w"] = null;
  const sma = sma200Series(btcWeekly);
  const last = btcWeekly[btcWeekly.length - 1];
  const lastSma = last ? sma.get(last.time) : undefined;
  if (last && lastSma) {
    const marks: { label: string; date: string; multiple: number }[] = [];
    const pushMark = (label: string, date: string, pick: (candle: Candle) => number) => {
      const candle = candleAt(btcWeekly, date);
      const value = candle ? sma.get(candle.time) : undefined;
      if (candle && value) marks.push({ label, date, multiple: pick(candle) / value });
    };
    // Techos y pisos que caen dentro de las velas de Binance (desde 2017).
    const first = btcWeekly[0]?.time ?? "";
    for (const cycle of closed) {
      if (cycle.top.date >= first) {
        pushMark("Techo " + cycle.top.date.slice(0, 4), cycle.top.date, (candle) => candle.high);
      }
      if (cycle.bottom.date >= first) {
        pushMark("Piso " + cycle.bottom.date.slice(0, 4), cycle.bottom.date, (candle) => candle.low);
      }
    }
    pushMark("Techo " + top.date.slice(0, 4), top.date, (candle) => candle.high);
    sma200w = { value: lastSma, multiple: last.close / lastSma, marks };
  }

  const recordOf = (halving: string) =>
    history?.cycles.find((cycle) => cycle.halving === halving) ?? null;

  return {
    halvings: [
      ...cycles.map((cycle) => ({ date: cycle.halving, projected: false })),
      { date: nextHalving, projected: true },
    ],
    nextHalving,
    blocksLeft,
    bands,
    current: currentBand
      ? {
          key: currentBand.key,
          start: currentBand.start,
          end: currentBand.end,
          projected: currentBand.projected,
          daysIn: daysBetween(currentBand.start, today),
          daysLeft: daysBetween(today, currentBand.end),
        }
      : null,
    top,
    low,
    bottomWindow,
    bottomPrice,
    next,
    sma200w,
    lastClose: last?.close ?? null,
    source,
    ranges: {
      bearDays: { min: Math.min(...offsets.bear), max: Math.max(...offsets.bear) },
      topDays: { min: Math.min(...offsets.top), max: Math.max(...offsets.top) },
      drawdown: { shallow: drawdownRange.shallow, deep: drawdownRange.deep },
      topMultiple: { low: multipleRange.low, high: multipleRange.high },
    },
    history: cycles.map((cycle) => {
      const cycleTop = cycle === current ? top : cycle.top;
      const record = recordOf(cycle.halving);
      return {
        halving: cycle.halving,
        rallyStart: daysBetween(cycle.halving, cycle.rallyStart),
        preHigh: daysBetween(cycle.halving, cycle.preHigh.date),
        breakout: daysBetween(cycle.halving, cycle.breakout),
        top: daysBetween(cycle.halving, cycleTop.date),
        bear: cycle.bottom.date ? daysBetween(cycle.top.date, cycle.bottom.date) : null,
        dates: {
          rallyStart: cycle.rallyStart,
          preHigh: cycle.preHigh.date,
          breakout: cycle.breakout,
          top: cycleTop.date,
          bottom: cycle.bottom.date || null,
        },
        topPrice: cycleTop.price,
        drawdown: cycle.bottom.date ? 1 - cycle.bottom.price / cycle.top.price : null,
        topMvrv: record?.top.mvrv ?? null,
        bottomMvrv: record?.bottom?.mvrv ?? null,
      };
    }),
  };
}

export function phaseLabel(key: CyclePhaseKey): string {
  return CYCLE_PHASES[key].label;
}
