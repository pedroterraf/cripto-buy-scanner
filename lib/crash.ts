// Cálculos de la pestaña Crash. Solo funciones puras sobre las series de FRED:
// el fetch vive en la ruta /api/crash.

import type { SeriesResult } from "@/lib/fred";
import {
  CRASH_SERIES,
  CRASH_THRESHOLDS,
  CRASH_TIMING,
  HYPERSCALER_ISSUANCE,
  PRE_CRASH_PEAKS,
  type CrashSeriesKey,
} from "@/lib/crash-config";
import { formatPct, formatPctLevel, formatUsdBillions } from "@/lib/format";
import type {
  CrashIndicator,
  CrashMethod,
  CrashPayload,
  CrashPhase,
  CrashPrediction,
  CrashWindow,
  RegimeRule,
  SeriesPoint,
} from "@/lib/types";

export type CrashBundle = Record<CrashSeriesKey, SeriesResult>;

const DAY_MS = 86_400_000;
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// ---------- fechas ----------

function toMs(iso: string): number {
  return Date.parse(iso + "T00:00:00Z");
}

export function addDays(iso: string, days: number): string {
  return new Date(toMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Primer día del mes `months` meses después (o antes) del de `iso`. */
function addMonths(iso: string, months: number): string {
  const date = new Date(toMs(iso));
  const total = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
  const year = Math.floor(total / 12);
  const month = total - year * 12 + 1;
  return year + "-" + String(month).padStart(2, "0") + "-01";
}

function monthOf(iso: string): string {
  return iso.slice(0, 7) + "-01";
}

function monthsBetween(from: string, to: string): number {
  const a = new Date(toMs(from));
  const b = new Date(toMs(to));
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
}

/** "jun-2027". */
export function monthLabel(iso: string): string {
  const date = new Date(toMs(iso));
  return MONTHS[date.getUTCMonth()] + "-" + date.getUTCFullYear();
}

/** "2T-2027". */
function quarterLabel(iso: string): string {
  const date = new Date(toMs(iso));
  return Math.floor(date.getUTCMonth() / 3) + 1 + "T-" + date.getUTCFullYear();
}

/** "ene–abr-2026" o "nov-2025–feb-2026" si cruza de año. */
function monthSpan(start: string, end: string): string {
  const a = new Date(toMs(start));
  const b = new Date(toMs(end));
  if (a.getUTCFullYear() === b.getUTCFullYear()) {
    return MONTHS[a.getUTCMonth()] + "–" + monthLabel(end);
  }
  return monthLabel(start) + "–" + monthLabel(end);
}

// ---------- números ----------

function num(value: number, digits: number): string {
  return value.toLocaleString("es-AR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatPp(value: number): string {
  return (value > 0 ? "+" : "") + num(value, 2) + " pp";
}

// ---------- series ----------

export function lastOf(points: SeriesPoint[]): SeriesPoint | null {
  return points.length ? points[points.length - 1] : null;
}

export function atOrBefore(points: SeriesPoint[], iso: string): SeriesPoint | null {
  let found: SeriesPoint | null = null;
  for (const point of points) {
    if (point.date > iso) break;
    found = point;
  }
  return found;
}

/** Un punto cada 7 días como mínimo, siempre con el último. */
export function weekly(points: SeriesPoint[]): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  let next = "";
  for (const point of points) {
    if (point.date >= next) {
      out.push(point);
      next = addDays(point.date, 7);
    }
  }
  const last = lastOf(points);
  if (last && lastOf(out)?.date !== last.date) out.push(last);
  return out;
}

/** a / b punto a punto sobre las fechas que tienen las dos series. */
export function ratioSeries(a: SeriesPoint[], b: SeriesPoint[], scale: number): SeriesPoint[] {
  const byDate = new Map(b.map((point) => [point.date, point.value]));
  const out: SeriesPoint[] = [];
  for (const point of a) {
    const other = byDate.get(point.date);
    if (other == null || other === 0) continue;
    out.push({ date: point.date, value: (point.value / other) * scale });
  }
  return out;
}

function diffSeries(a: SeriesPoint[], b: SeriesPoint[]): SeriesPoint[] {
  const byDate = new Map(b.map((point) => [point.date, point.value]));
  const out: SeriesPoint[] = [];
  for (const point of a) {
    const other = byDate.get(point.date);
    if (other == null) continue;
    out.push({ date: point.date, value: point.value - other });
  }
  return out;
}

/** Variación interanual en % de una serie trimestral. */
export function yoySeries(points: SeriesPoint[]): SeriesPoint[] {
  const byDate = new Map(points.map((point) => [point.date, point.value]));
  const out: SeriesPoint[] = [];
  for (const point of points) {
    const previous = byDate.get(addMonths(point.date, -12));
    if (previous == null || previous === 0) continue;
    out.push({ date: point.date, value: (point.value / previous - 1) * 100 });
  }
  return out;
}

function movingAverage(points: SeriesPoint[], size: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let index = size - 1; index < points.length; index++) {
    let sum = 0;
    for (let back = 0; back < size; back++) sum += points[index - back].value;
    out.push({ date: points[index].date, value: sum / size });
  }
  return out;
}

function valueAt(points: SeriesPoint[], iso: string): number | null {
  return points.find((point) => point.date === iso)?.value ?? null;
}

/** "Antes de 2000 · 2008 · 2022: 28% · 36% · 24%". */
function preCrashLine(points: SeriesPoint[], format: (value: number) => string): string | null {
  const values = PRE_CRASH_PEAKS.map((peak) => valueAt(points, peak.quarter));
  if (values.some((value) => value == null)) return null;
  return (
    "Antes de " +
    PRE_CRASH_PEAKS.map((peak) => peak.label).join(" · ") +
    ": " +
    values.map((value) => format(value as number)).join(" · ")
  );
}

export function offIndicator(
  base: Pick<CrashIndicator, "key" | "label" | "source" | "inverted">,
  error: string,
): CrashIndicator {
  return {
    ...base,
    value: "—",
    date: null,
    status: "sin-datos",
    statusLabel: "Sin datos",
    note: "",
    history: null,
    spark: [],
    manual: false,
    error,
  };
}

function firstError(...series: SeriesResult[]): string | null {
  const broken = series.filter((item) => item.error);
  if (!broken.length) return null;
  return broken.map((item) => item.id + ": " + item.error).join(" · ");
}

// ---------- análisis ----------

interface AaaRead {
  last: SeriesPoint;
  change12m: number | null;
  /** Fecha de la última vez que estuvo tan alta, fuera de los últimos 90 días. */
  highSince: string | null;
}

function readAaa(points: SeriesPoint[]): AaaRead | null {
  const last = lastOf(points);
  if (!last) return null;
  const yearAgo = atOrBefore(points, addDays(last.date, -365));
  const cutoff = addDays(last.date, -90);
  const recentMax = Math.max(...points.filter((p) => p.date > cutoff).map((p) => p.value));
  let highSince: string | null = null;
  for (let index = points.length - 1; index >= 0; index--) {
    const point = points[index];
    if (point.date > cutoff) continue;
    if (point.value >= recentMax) {
      highSince = point.date;
      break;
    }
  }
  return {
    last,
    change12m: yearAgo ? last.value - yearAgo.value : null,
    highSince,
  };
}

interface SpreadRead {
  last: SeriesPoint;
  peak: SeriesPoint;
  /** Último mes (promedio de 3) dentro de la meseta del techo. */
  plateauEnd: string;
  turning: boolean;
}

function readSpread(spread: SeriesPoint[]): SpreadRead | null {
  const last = lastOf(spread);
  const smooth = movingAverage(spread, CRASH_THRESHOLDS.spreadSmoothMonths);
  const lastSmooth = lastOf(smooth);
  if (!last || !lastSmooth) return null;
  const from = addMonths(lastSmooth.date, -CRASH_THRESHOLDS.spreadPeakLookbackMonths);
  const recent = smooth.filter((point) => point.date >= from);
  let peak = recent[0];
  for (const point of recent) if (point.value > peak.value) peak = point;
  let plateauEnd = peak.date;
  for (const point of recent) {
    if (point.date >= peak.date && point.value >= peak.value - CRASH_THRESHOLDS.spreadPlateauTolPp) {
      plateauEnd = point.date;
    }
  }
  // La meseta se mide suavizada; el techo que se muestra es el dato mensual real.
  let rawPeak = last;
  for (const point of spread) {
    if (point.date >= from && point.value > rawPeak.value) rawPeak = point;
  }
  return { last, peak: rawPeak, plateauEnd, turning: lastSmooth.date > plateauEnd };
}

/** Promedio mensual de una serie diaria, fechado el primer día del mes. */
function monthlyAverage(points: SeriesPoint[]): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  let month = "";
  let sum = 0;
  let count = 0;
  for (const point of points) {
    const key = monthOf(point.date);
    if (key !== month) {
      if (count) out.push({ date: month, value: sum / count });
      month = key;
      sum = 0;
      count = 0;
    }
    sum += point.value;
    count++;
  }
  if (count) out.push({ date: month, value: sum / count });
  return out;
}

interface DivergenceRead {
  /** Mes del mínimo de la tasa desde el que sube con la bolsa en alza; null si no hay divergencia. */
  start: string | null;
  aaaRise: number | null;
  spRise: number | null;
}

/**
 * Busca el arranque de la divergencia actual: el mínimo mensual de la tasa Aaa
 * en la ventana reciente, siempre que desde ahí la tasa y el S&P hayan subido.
 */
function readDivergence(aaa: SeriesPoint[], sp: SeriesPoint[]): DivergenceRead {
  const aaaMonthly = monthlyAverage(aaa);
  const spMonthly = monthlyAverage(sp);
  const last = lastOf(aaaMonthly);
  const spLast = lastOf(spMonthly);
  if (!last || !spLast) return { start: null, aaaRise: null, spRise: null };
  const from = addMonths(last.date, -CRASH_TIMING.divergenceLookbackMonths);
  const recent = aaaMonthly.filter((point) => point.date >= from);
  let trough = recent[0];
  for (const point of recent) if (point.value < trough.value) trough = point;
  const spAtTrough = spMonthly.find((point) => point.date === trough.date);
  const aaaRise = last.value - trough.value;
  const spRise = spAtTrough ? (spLast.value / spAtTrough.value - 1) * 100 : null;
  const active =
    trough.date < last.date &&
    aaaRise >= CRASH_TIMING.divergenceMinRisePp &&
    spRise != null &&
    spRise > 0;
  return { start: active ? trough.date : null, aaaRise, spRise };
}

function correlation(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 8) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sx += (xs[i] - mx) ** 2;
    sy += (ys[i] - my) ** 2;
  }
  return sx && sy ? sxy / Math.sqrt(sx * sy) : null;
}

/**
 * Correlación entre el spread (promedio del trimestre) y los beneficios a/a
 * k trimestres después, para k = 0..12. Se recalcula con cada dato nuevo.
 */
function leadCorrelation(yoy: SeriesPoint[], spread: SeriesPoint[]): CrashPrediction["correlation"] {
  const byMonth = new Map(spread.map((point) => [point.date, point.value]));
  const quarterAvg = (iso: string): number | null => {
    const values = [0, 1, 2].map((offset) => byMonth.get(addMonths(iso, offset)));
    if (values.some((value) => value == null)) return null;
    return ((values[0] as number) + (values[1] as number) + (values[2] as number)) / 3;
  };
  const results: { months: number; r: number }[] = [];
  for (let k = 0; k <= CRASH_TIMING.correlationMaxQuarters; k++) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const point of yoy) {
      const lead = quarterAvg(addMonths(point.date, -3 * k));
      if (lead == null) continue;
      xs.push(lead);
      ys.push(point.value);
    }
    const r = correlation(xs, ys);
    if (r != null) results.push({ months: k * 3, r });
  }
  if (!results.length) return null;
  let best = results[0];
  for (const item of results) if (item.r > best.r) best = item;
  const ruleMonths = CRASH_TIMING.turnLeadMonths.avg;
  return {
    bestMonths: best.months,
    bestR: best.r,
    ruleMonths,
    ruleR: results.find((item) => item.months === ruleMonths)?.r ?? null,
  };
}

// ---------- indicadores ----------

function aaaIndicator(series: SeriesResult, read: AaaRead | null): CrashIndicator {
  const base = {
    key: "aaa",
    label: "Tasa corporativa AAA",
    source: "FRED · DAAA (Moody's Aaa, diaria)",
    inverted: true,
  };
  if (series.error || !read) return offIndicator(base, series.error ?? "Sin observaciones");
  const { last, change12m, highSince } = read;
  const t = CRASH_THRESHOLDS;

  let status: CrashIndicator["status"] = "margen";
  let statusLabel = "Sin presión";
  if (last.value >= t.aaaTriggerPct) {
    status = "alerta";
    statusLabel = "Detonante: > " + formatPctLevel(t.aaaTriggerPct, 1);
  } else if (last.value >= t.aaaAlertPct || (change12m ?? 0) >= t.aaaRise12mPp) {
    status = "alerta";
    statusLabel = "Alerta";
  } else if ((change12m ?? 0) > 0) {
    status = "vigilar";
    statusLabel = "Subiendo";
  }

  const parts: string[] = [];
  parts.push(highSince ? "La más alta desde " + monthLabel(highSince) + "." : "Máximo de la serie.");
  if (change12m != null) parts.push(formatPp(change12m) + " en 12 meses.");
  parts.push("Arriba de " + formatPctLevel(t.aaaTriggerPct, 1) + " adelanta el crash.");

  const yearsBack = addDays(last.date, -730);
  return {
    ...base,
    value: formatPctLevel(last.value),
    date: last.date,
    status,
    statusLabel,
    note: parts.join(" "),
    history: null,
    spark: weekly(series.points.filter((point) => point.date >= yearsBack)),
    manual: false,
    error: null,
  };
}

function hyperscalerIndicator(today: string): CrashIndicator {
  const h = HYPERSCALER_ISSUANCE;
  const multiple = h.ytdB / h.baselineB;
  const age = Math.round((toMs(today) - toMs(h.asOf)) / DAY_MS);
  const stale = age > h.staleDays;
  const alert = multiple >= h.alertMultiple;
  return {
    key: "hyperscalers",
    label: "Bonos de las gigantes IA",
    value: formatUsdBillions(h.ytdB),
    date: h.asOf,
    status: alert ? "alerta" : multiple >= 2 ? "vigilar" : "margen",
    statusLabel: alert ? "Alerta" : multiple >= 2 ? "Creciendo" : "Normal",
    note:
      "Emitido en " +
      h.year +
      " por Alphabet, Amazon, Meta, Microsoft y Oracle: " +
      num(multiple, 0) +
      "× el promedio 2020–24." +
      (stale
        ? " Dato manual de hace " + age + " días: actualizarlo en lib/crash-config.ts."
        : ""),
    history: h.history,
    spark: [],
    inverted: true,
    source: h.source,
    manual: true,
    error: null,
  };
}

function debtToEquityIndicator(debt: SeriesResult, equity: SeriesResult): CrashIndicator {
  const base = {
    key: "debt-equity",
    label: "Deuda / valor en bolsa",
    source: "FRED · BCNSDODNS / NCBEILQ027S (Fed Z.1)",
    inverted: false,
  };
  const error = firstError(debt, equity);
  const ratio = ratioSeries(debt.points, equity.points, 100);
  const last = lastOf(ratio);
  if (error || !last) return offIndicator(base, error ?? "No se pudieron alinear las series");

  const previous = ratio.slice(0, -1);
  let low = previous[0];
  for (const point of previous) if (point.value < low.value) low = point;
  const recordLow = last.value <= low.value;
  const preCrash = PRE_CRASH_PEAKS.map((peak) => valueAt(ratio, peak.quarter)).filter(
    (value): value is number => value != null,
  );
  const lowestPreCrash = preCrash.length ? Math.min(...preCrash) : null;
  const highestPreCrash = preCrash.length ? Math.max(...preCrash) : null;
  const t = CRASH_THRESHOLDS;

  let status: CrashIndicator["status"] = "margen";
  let statusLabel = "Valuación normal";
  if (
    recordLow ||
    last.value <= low.value + t.debtToEquityNearLowPp ||
    (lowestPreCrash != null && last.value <= lowestPreCrash)
  ) {
    status = "alerta";
    statusLabel = "Alerta: sobrevaluación";
  } else if (highestPreCrash != null && last.value <= highestPreCrash) {
    status = "vigilar";
    statusLabel = "Cara";
  }

  const debtNow = lastOf(debt.points);
  const note = recordLow
    ? "Mínimo histórico. La deuda está en máximos (" +
      formatUsdBillions((debtNow?.value ?? 0) / 1000) +
      "), pero el valor en bolsa sube más rápido."
    : num(last.value - low.value, 1) +
      " pp sobre el mínimo histórico (" +
      num(low.value, 1) +
      "%, " +
      quarterLabel(low.date) +
      ").";

  return {
    ...base,
    value: num(last.value, 1) + "%",
    date: last.date,
    status,
    statusLabel,
    note: note + " Toca piso antes de cada crash.",
    history: preCrashLine(ratio, (value) => num(value, 0) + "%"),
    spark: ratio.slice(-40),
    manual: false,
    error: null,
  };
}

function debtToProfitsIndicator(debt: SeriesResult, profits: SeriesResult): CrashIndicator {
  const base = {
    key: "debt-profits",
    label: "Deuda / beneficios",
    source: "FRED · BCNSDODNS / CP",
    inverted: true,
  };
  const error = firstError(debt, profits);
  // Deuda en millones, beneficios en miles de millones anualizados: años de beneficio.
  const ratio = ratioSeries(debt.points, profits.points, 1 / 1000);
  const last = lastOf(ratio);
  if (error || !last) return offIndicator(base, error ?? "No se pudieron alinear las series");
  const t = CRASH_THRESHOLDS;

  let status: CrashIndicator["status"] = "margen";
  let statusLabel = "Margen para endeudarse";
  if (last.value >= t.debtToProfitsAlert) {
    status = "alerta";
    statusLabel = "Sin margen";
  } else if (last.value >= t.debtToProfitsWatch) {
    status = "vigilar";
    statusLabel = "Poco margen";
  }

  return {
    ...base,
    value: num(last.value, 1) + "x",
    date: last.date,
    status,
    statusLabel,
    note:
      "Años de beneficios para pagar toda la deuda. " +
      (status === "margen"
        ? "Pueden pagarla y seguir tomando más."
        : "Cerca o arriba del nivel de 2007."),
    history: preCrashLine(ratio, (value) => num(value, 1) + "x"),
    spark: ratio.slice(-40),
    manual: false,
    error: null,
  };
}

function profitsIndicator(profits: SeriesResult, yoy: SeriesPoint[]): CrashIndicator {
  const base = {
    key: "profits",
    label: "Beneficios corporativos",
    source: "FRED · CP (después de impuestos), a/a",
    inverted: false,
  };
  const last = lastOf(yoy);
  if (profits.error || !last) return offIndicator(base, profits.error ?? "Sin observaciones");
  const t = CRASH_THRESHOLDS;

  let status: CrashIndicator["status"] = "margen";
  let statusLabel = "Aún hay tiempo";
  if (last.value < t.profitsTriggerPct) {
    status = "alerta";
    statusLabel = "Detonante: en negativo";
  } else if (last.value < t.profitsWatchPct) {
    status = "vigilar";
    statusLabel = "Pierden fuerza";
  }

  return {
    ...base,
    value: formatPct(last.value),
    date: last.date,
    status,
    statusLabel,
    note:
      "Interanual (" +
      quarterLabel(last.date) +
      "). Antes de 2000 y 2008 ya venían cayendo; en 2022 el crash lo hicieron las tasas.",
    history: preCrashLine(yoy, (value) => formatPct(value, 0)),
    spark: yoy.slice(-24),
    manual: false,
    error: null,
  };
}

function spreadIndicator(
  corp10: SeriesResult,
  ust2: SeriesResult,
  read: SpreadRead | null,
  method: CrashMethod,
): CrashIndicator {
  const base = {
    key: "spread",
    label: "Corp. 10a − Tesoro 2a",
    source: "FRED · HQMCB10YR − GS2, mensual",
    inverted: false,
  };
  const error = firstError(corp10, ust2);
  if (error || !read) return offIndicator(base, error ?? "Sin observaciones");
  const spread = diffSeries(corp10.points, ust2.points);

  return {
    ...base,
    value: num(read.last.value, 2) + " pp",
    date: read.last.date,
    status: read.turning ? "vigilar" : "margen",
    statusLabel: read.turning ? "Ya giró" : "En meseta",
    note:
      "Anticipa los beneficios 18 meses. Techo de ~" +
      num(read.peak.value, 2) +
      " pp (" +
      monthLabel(read.peak.date) +
      ")" +
      (read.turning
        ? "; giro de beneficios en " + method.range + "."
        : "; todavía no bajó de su techo."),
    history: null,
    spark: spread.slice(-36),
    manual: false,
    error: null,
  };
}

// ---------- ventanas ----------

function spreadMethod(read: SpreadRead | null): CrashMethod {
  const title = "Giro de beneficios (spread +18 meses)";
  const lead = CRASH_TIMING.spreadLeadMonths;
  if (!read) {
    return { title, range: "Sin datos", detail: "Falta el spread corp. 10a − Tesoro 2a.", start: null, end: null };
  }
  if (!read.turning) {
    const start = addMonths(read.last.date, lead);
    return {
      title,
      range: "no antes de " + monthLabel(start),
      detail:
        "El spread sigue en su techo (~" +
        num(read.peak.value, 2) +
        " pp): mientras no baje, los beneficios tienen soporte 18 meses más.",
      start,
      end: null,
    };
  }
  const plateauStart = addMonths(read.plateauEnd, -(CRASH_TIMING.plateauWindowMonths - 1));
  const start = addMonths(plateauStart, lead);
  const end = addMonths(read.plateauEnd, lead);
  return {
    title,
    range: monthLabel(start) + " → " + monthLabel(end),
    detail:
      "Fin de la meseta del spread (" +
      monthSpan(plateauStart, read.plateauEnd) +
      ") + 18 meses: ahí los beneficios dejan de sostenerse. Marca el momento, no el tamaño.",
    start,
    end,
  };
}

function analogyMethod(divergence: DivergenceRead): CrashMethod {
  const [min, max] = CRASH_TIMING.divergenceMonths;
  const from = divergence.start;
  if (!from) {
    return {
      title: "Analogía con 2000 y 2008",
      range: "sin divergencia",
      detail:
        "Hoy la tasa AAA no está subiendo junto con la bolsa: el reloj de " +
        min +
        "–" +
        max +
        " meses de 2000 y 2008 no arrancó.",
      start: null,
      end: null,
    };
  }
  const start = addMonths(from, min);
  const end = addMonths(from, max);
  return {
    title: "Analogía con 2000 y 2008",
    range: monthLabel(start) + " → " + monthLabel(end),
    detail:
      "Tasa ↑ con bolsa ↑ desde " +
      monthLabel(from) +
      " (mínimo de la tasa; desde ahí " +
      formatPp(divergence.aaaRise ?? 0) +
      ", S&P " +
      formatPct(divergence.spRise ?? 0) +
      "). En 2000 y 2008, de ahí al pico pasaron " +
      min +
      " y " +
      max +
      " meses.",
    start,
    end,
  };
}

function profitsMethod(yoy: SeriesPoint[]): CrashMethod {
  const title = "Beneficios que se dan vuelta";
  const last = lastOf(yoy);
  if (!last) return { title, range: "Sin datos", detail: "Falta la serie CP.", start: null, end: null };
  if (last.value < 0) {
    return {
      title,
      range: "ya en negativo",
      detail: "Los beneficios ya caen interanual (" + quarterLabel(last.date) + "): el detonante clásico está encendido.",
      start: monthOf(last.date),
      end: monthOf(last.date),
    };
  }
  const [qMin, qMax] =
    last.value >= CRASH_THRESHOLDS.profitsWatchPct
      ? CRASH_TIMING.profitReversalQuarters
      : ([1, 2] as const);
  // Fecha del trimestre = su primer mes. Se publica ~2 meses después de que cierra.
  const shown = (quarters: number) =>
    addMonths(last.date, quarters * 3 + 3 + CRASH_TIMING.profitPublishLagMonths);
  const start = shown(qMin);
  const end = shown(qMax);
  return {
    title,
    range: "no antes de " + monthLabel(start),
    detail:
      "Pasar de " +
      formatPct(last.value, 0) +
      " a negativo lleva " +
      qMin +
      "–" +
      qMax +
      " trimestres, y el dato sale ~2 meses tarde.",
    start,
    end,
  };
}

/**
 * Predicción principal. El giro es el primer mes del tramo final de la meseta
 * (cuando el spread deja de subir y empieza a bajar); el crash cae en promedio
 * 18 meses después, entre 12 y 24.
 */
function buildPrediction(
  read: SpreadRead | null,
  today: string,
  fit: CrashPrediction["correlation"],
): CrashPrediction {
  const { avg, min, max } = CRASH_TIMING.turnLeadMonths;
  const month = monthOf(today);
  const empty = {
    date: null,
    rangeStart: null,
    rangeEnd: null,
    range: null,
    turnDate: null,
    monthsTo: null,
    correlation: fit,
  };
  if (!read) {
    return { ...empty, label: "Sin datos", phase: "sin-datos", detail: "Falta el spread corp. 10a − Tesoro 2a." };
  }
  if (!read.turning) {
    return {
      ...empty,
      label: "Sin giro todavía",
      rangeStart: addMonths(read.last.date, min),
      phase: "antes",
      detail:
        "El spread sigue en su techo (~" +
        num(read.peak.value, 2) +
        " pp). Cuando pase de subir a bajar, el crash llega en promedio " +
        avg +
        " meses después: no antes de " +
        monthLabel(addMonths(read.last.date, min)) +
        ".",
    };
  }
  const turn = addMonths(read.plateauEnd, -(CRASH_TIMING.plateauWindowMonths - 1));
  const date = addMonths(turn, avg);
  const rangeStart = addMonths(turn, min);
  const rangeEnd = addMonths(turn, max);
  const phase: CrashPhase = month < rangeStart ? "antes" : month <= rangeEnd ? "dentro" : "despues";
  return {
    date,
    label: monthLabel(date),
    rangeStart,
    rangeEnd,
    range: monthLabel(rangeStart) + " → " + monthLabel(rangeEnd),
    turnDate: turn,
    monthsTo: monthsBetween(month, date),
    correlation: fit,
    phase,
    detail:
      "El spread bono corporativo 10a − Tesoro 2a pasó de subir a bajar en " +
      monthSpan(turn, read.plateauEnd) +
      " (techo ~" +
      num(read.peak.value, 2) +
      " pp, hoy " +
      num(read.last.value, 2) +
      "). Desde ese giro, el crash llega en promedio " +
      avg +
      " meses después, entre " +
      min +
      " y " +
      max +
      ".",
  };
}

function combineWindow(methods: CrashMethod[], earliest: string | null, today: string): CrashWindow {
  const ranged = methods.filter((method) => method.start && method.end);
  if (!ranged.length) {
    return { start: null, end: null, label: "Sin datos", range: null, monthsToStart: null, phase: "sin-datos", earliest };
  }
  let start = ranged.map((method) => method.start as string).sort()[0];
  let end = ranged.map((method) => method.end as string).sort().slice(-1)[0];
  if (earliest && earliest > start) start = earliest;
  if (end < start) end = start;
  const month = monthOf(today);
  const phase = month < start ? "antes" : month <= end ? "dentro" : "despues";
  return {
    start,
    end,
    label: quarterLabel(start) + " → " + quarterLabel(end),
    range: monthLabel(start) + " → " + monthLabel(end),
    monthsToStart: Math.max(0, monthsBetween(month, start)),
    phase,
    earliest,
  };
}

// ---------- reglas ----------

function rule(label: string, met: boolean | null, detail: string): RegimeRule {
  return { label, met, detail };
}

function buildRules(
  bundle: CrashBundle,
  aaa: AaaRead | null,
  yoy: SeriesPoint[],
): { divergence: RegimeRule; accelerators: RegimeRule[]; delayers: RegimeRule[] } {
  const t = CRASH_THRESHOLDS;
  const profit = lastOf(yoy);

  const sp = bundle.sp500.points;
  const spLast = lastOf(sp);
  const spYearAgo = spLast ? atOrBefore(sp, addDays(spLast.date, -365)) : null;
  const spChange = spLast && spYearAgo ? (spLast.value / spYearAgo.value - 1) * 100 : null;
  const divergenceMet =
    aaa?.change12m == null || spChange == null ? null : aaa.change12m > 0 && spChange > 0;
  const divergence = rule(
    "Tasa AAA ↑ y S&P 500 ↑ en 12 meses",
    divergenceMet,
    aaa?.change12m != null && spChange != null
      ? "tasa " + formatPp(aaa.change12m) + " · S&P " + formatPct(spChange)
      : "sin datos",
  );

  const dff = bundle.dff.points;
  const dffLast = lastOf(dff);
  const dffBefore = dffLast ? atOrBefore(dff, addDays(dffLast.date, -182)) : null;
  const fedChange = dffLast && dffBefore ? dffLast.value - dffBefore.value : null;

  const h = HYPERSCALER_ISSUANCE;
  const manual = (value: boolean | null) =>
    value == null ? "sin dato · manual" : value ? "sí · manual" : "no · manual";

  return {
    divergence,
    accelerators: [
      rule(
        "Beneficios interanuales en negativo",
        profit ? profit.value < t.profitsTriggerPct : null,
        profit ? formatPct(profit.value) : "sin datos",
      ),
      rule(
        "Tasa AAA arriba de " + formatPctLevel(t.aaaTriggerPct, 1),
        aaa ? aaa.last.value > t.aaaTriggerPct : null,
        aaa ? formatPctLevel(aaa.last.value) : "sin datos",
      ),
      rule("Una emisión de hyperscaler que no se coloca", h.failedDeal, manual(h.failedDeal)),
    ],
    delayers: [
      rule(
        "La Fed baja tasas",
        fedChange == null ? null : fedChange <= -t.fedCut6mPp,
        fedChange == null ? "sin datos" : formatPp(fedChange) + " en 6 meses",
      ),
      rule(
        "Beneficios arriba de +" + t.profitsWatchPct + "%",
        profit ? profit.value > t.profitsWatchPct : null,
        profit ? formatPct(profit.value) : "sin datos",
      ),
      rule("El capex IA ya genera ingresos reales", h.capexRevenue, manual(h.capexRevenue)),
    ],
  };
}

// ---------- payload ----------

export function buildCrashPayload(bundle: CrashBundle, now = new Date()): CrashPayload {
  const today = now.toISOString().slice(0, 10);
  const aaaRead = bundle.aaa.error ? null : readAaa(bundle.aaa.points);
  const yoy = yoySeries(bundle.profits.points);
  const spread = diffSeries(bundle.corp10.points, bundle.ust2.points);
  const spreadRead = bundle.corp10.error || bundle.ust2.error ? null : readSpread(spread);

  const divergence = readDivergence(bundle.aaa.points, bundle.sp500.points);
  const methods = [spreadMethod(spreadRead), analogyMethod(divergence), profitsMethod(yoy)];
  const earliest = bundle.profits.error ? null : methods[2].start;
  const window = combineWindow(methods.slice(0, 2), earliest, today);

  const indicators = [
    aaaIndicator(bundle.aaa, aaaRead),
    hyperscalerIndicator(today),
    debtToEquityIndicator(bundle.debt, bundle.equity),
    debtToProfitsIndicator(bundle.debt, bundle.profits),
    profitsIndicator(bundle.profits, yoy),
    spreadIndicator(bundle.corp10, bundle.ust2, spreadRead, methods[0]),
  ];

  const sp500 = weekly(bundle.sp500.points);
  const chartStart = sp500[0]?.date ?? addMonths(today, -120);
  const lead = CRASH_TIMING.spreadLeadMonths;

  return {
    generatedAt: now.toISOString(),
    prediction: buildPrediction(spreadRead, today, leadCorrelation(yoy, spread)),
    window,
    methods,
    ...buildRules(bundle, aaaRead, yoy),
    indicators,
    charts: {
      sp500,
      aaa: weekly(bundle.aaa.points.filter((point) => point.date >= chartStart)),
      profitsYoy: yoy.filter((point) => point.date >= CRASH_SERIES.corp10.start),
      spreadLead: spread.map((point) => ({ date: addMonths(point.date, lead), value: point.value })),
      projectedFrom: today,
    },
    failed: (Object.values(bundle) as SeriesResult[])
      .filter((series) => series.error)
      .map((series) => series.id),
  };
}
