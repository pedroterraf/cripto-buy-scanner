// Cálculos de la pestaña Liquidez. Todo normalizado a miles de millones de USD;
// las tasas y el spread quedan en % como los publica FRED.

import type { FredBundle, SeriesResult } from "@/lib/fred";
import {
  FRED_SERIES,
  LIQUIDITY_CHART_START,
  LIQUIDITY_THRESHOLDS,
} from "@/lib/liquidity-config";
import {
  formatBasisPoints,
  formatDeltaUsdB,
  formatPct,
  formatPctLevel,
} from "@/lib/format";
import type {
  LiquidityChange,
  LiquidityMetric,
  LiquidityUnit,
  RegimeKey,
  RegimeResult,
  RegimeRule,
  SeriesPoint,
} from "@/lib/types";

const DAY_MS = 86_400_000;
const WEEKLY_SPARK = 52;
const MONTHLY_SPARK = 36;
const DAILY_SPARK = 120;

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso + "T00:00:00Z") + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function lastOf(points: SeriesPoint[]): SeriesPoint | null {
  return points.length ? points[points.length - 1] : null;
}

/** Último punto con fecha <= iso. Sirve para alinear una serie diaria a un miércoles. */
function atOrBefore(points: SeriesPoint[], iso: string): SeriesPoint | null {
  let found: SeriesPoint | null = null;
  for (const point of points) {
    if (point.date > iso) break;
    found = point;
  }
  return found;
}

/** Igual que atOrBefore pero sin mirar más atrás que maxBackDays. */
function nearBefore(
  points: SeriesPoint[],
  iso: string,
  maxBackDays: number,
): SeriesPoint | null {
  const found = atOrBefore(points, iso);
  if (!found) return null;
  const gap = (Date.parse(iso + "T00:00:00Z") - Date.parse(found.date + "T00:00:00Z")) / DAY_MS;
  return gap <= maxBackDays ? found : null;
}

function spark(points: SeriesPoint[], keep: number): SeriesPoint[] {
  return points.slice(-keep);
}

function pctChange(from: number, to: number): number | null {
  if (!Number.isFinite(from) || from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

/** Variación contra el punto steps posiciones atrás (series de paso regular). */
function changeBySteps(
  points: SeriesPoint[],
  steps: number,
  label: string,
  absUnit: LiquidityUnit,
  scale = 1,
): LiquidityChange {
  const last = lastOf(points);
  const previous = points.length > steps ? points[points.length - 1 - steps] : null;
  if (!last || !previous) return { label, abs: null, absUnit, pct: null };
  return {
    label,
    abs: (last.value - previous.value) * scale,
    absUnit,
    pct: pctChange(previous.value, last.value),
  };
}

/** Variación contra el dato de hace days días (series diarias con huecos). */
function changeByDays(
  points: SeriesPoint[],
  days: number,
  label: string,
  absUnit: LiquidityUnit,
  scale = 1,
): LiquidityChange {
  const last = lastOf(points);
  if (!last) return { label, abs: null, absUnit, pct: null };
  const previous = atOrBefore(points, addDays(last.date, -days));
  if (!previous || previous.date === last.date) {
    return { label, abs: null, absUnit, pct: null };
  }
  return {
    label,
    abs: (last.value - previous.value) * scale,
    absUnit,
    pct: pctChange(previous.value, last.value),
  };
}

/**
 * Liquidez neta = balance de la Fed − TGA − repos reversos, en miles de millones.
 * Se arma sobre los miércoles del balance; para el RRP (diario) se toma el valor
 * del miércoles o el del último día hábil anterior.
 */
export function buildNetLiquidity(
  walcl: SeriesResult,
  tga: SeriesResult,
  rrp: SeriesResult,
): { points: SeriesPoint[]; error: string | null } {
  const broken = [walcl, tga, rrp].filter((series) => series.error);
  if (broken.length) {
    return {
      points: [],
      error: "Falta " + broken.map((series) => series.id).join(", "),
    };
  }
  const points: SeriesPoint[] = [];
  for (const week of walcl.points) {
    const treasury = nearBefore(tga.points, week.date, 7);
    const repo = nearBefore(rrp.points, week.date, 7);
    if (!treasury || !repo) continue;
    points.push({ date: week.date, value: week.value - treasury.value - repo.value });
  }
  if (!points.length) return { points: [], error: "No se pudieron alinear las series" };
  return { points, error: null };
}

/** M2 interanual, en %. */
export function m2YearOverYear(points: SeriesPoint[]): number | null {
  const last = lastOf(points);
  if (!last || points.length <= 12) return null;
  return pctChange(points[points.length - 13].value, last.value);
}

/** M2 de los últimos 3 meses, llevada a tasa anual, en %. */
export function m2ThreeMonthAnnualized(points: SeriesPoint[]): number | null {
  const last = lastOf(points);
  if (!last || points.length <= 3) return null;
  const previous = points[points.length - 4].value;
  if (previous <= 0) return null;
  return (Math.pow(last.value / previous, 4) - 1) * 100;
}

/** Serie de variación interanual, para la sparkline de M2. */
function yearOverYearSeries(points: SeriesPoint[]): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let index = 12; index < points.length; index += 1) {
    const change = pctChange(points[index - 12].value, points[index].value);
    if (change != null) out.push({ date: points[index].date, value: change });
  }
  return out;
}

/** SOFR − IORB en puntos básicos, alineado por fecha. */
export function fundingStressSeries(
  sofr: SeriesResult,
  iorb: SeriesResult,
): SeriesPoint[] {
  if (sofr.error || iorb.error) return [];
  const out: SeriesPoint[] = [];
  for (const point of sofr.points) {
    const rate = nearBefore(iorb.points, point.date, 7);
    if (!rate) continue;
    out.push({ date: point.date, value: (point.value - rate.value) * 100 });
  }
  return out;
}

interface MetricInput {
  key: string;
  label: string;
  source: string;
  hint: string;
  unit: LiquidityUnit;
  inverted: boolean;
  error: string | null;
  points: SeriesPoint[];
  changes: LiquidityChange[];
  sparkPoints?: SeriesPoint[];
  sparkKeep: number;
}

function metric(input: MetricInput): LiquidityMetric {
  const { points, sparkPoints, sparkKeep, changes, ...rest } = input;
  const last = lastOf(points);
  return {
    ...rest,
    value: last ? last.value : null,
    date: last ? last.date : null,
    changes: rest.error ? [] : changes,
    spark: rest.error ? [] : spark(sparkPoints ?? points, sparkKeep),
  };
}

function fredSource(id: string): string {
  return "FRED · " + id;
}

export function buildMetrics(
  bundle: FredBundle,
  stablecoins: SeriesResult,
  net: { points: SeriesPoint[]; error: string | null },
): LiquidityMetric[] {
  const stress = fundingStressSeries(bundle.sofr, bundle.iorb);
  const stressError =
    bundle.sofr.error ?? bundle.iorb.error ?? (stress.length ? null : "Sin datos");

  return [
    metric({
      key: "net",
      label: "Liquidez neta",
      source: "FRED · WALCL − WTREGEN − RRPONTSYD",
      hint: "Balance de la Fed menos la caja del Tesoro y los repos reversos.",
      unit: "usd-b",
      inverted: false,
      error: net.error,
      points: net.points,
      sparkKeep: WEEKLY_SPARK,
      changes: [
        changeBySteps(net.points, 1, "1 sem", "usd-b"),
        changeBySteps(net.points, 4, "4 sem", "usd-b"),
        changeBySteps(net.points, 13, "13 sem", "usd-b"),
      ],
    }),
    metric({
      key: "walcl",
      label: FRED_SERIES.walcl.label,
      source: fredSource(FRED_SERIES.walcl.id),
      hint: "Activos totales. Si sube fuerte y sostenido, la Fed está comprando.",
      unit: "usd-b",
      inverted: false,
      error: bundle.walcl.error,
      points: bundle.walcl.points,
      sparkKeep: WEEKLY_SPARK,
      changes: [
        changeBySteps(bundle.walcl.points, 1, "1 sem", "usd-b"),
        changeBySteps(bundle.walcl.points, 4, "4 sem", "usd-b"),
        changeBySteps(bundle.walcl.points, 13, "13 sem", "usd-b"),
      ],
    }),
    metric({
      key: "reserves",
      label: FRED_SERIES.reserves.label,
      source: fredSource(FRED_SERIES.reserves.id),
      hint: "Lo que los bancos tienen en la Fed. Es el combustible del crédito.",
      unit: "usd-b",
      inverted: false,
      error: bundle.reserves.error,
      points: bundle.reserves.points,
      sparkKeep: WEEKLY_SPARK,
      changes: [
        changeBySteps(bundle.reserves.points, 1, "1 sem", "usd-b"),
        changeBySteps(bundle.reserves.points, 4, "4 sem", "usd-b"),
        changeBySteps(bundle.reserves.points, 13, "13 sem", "usd-b"),
      ],
    }),
    metric({
      key: "tga",
      label: FRED_SERIES.tga.label,
      source: fredSource(FRED_SERIES.tga.id),
      hint: "Caja del Tesoro. Cuando se llena, drena liquidez del sistema.",
      unit: "usd-b",
      inverted: true,
      error: bundle.tga.error,
      points: bundle.tga.points,
      sparkKeep: WEEKLY_SPARK,
      changes: [
        changeBySteps(bundle.tga.points, 1, "1 sem", "usd-b"),
        changeBySteps(bundle.tga.points, 4, "4 sem", "usd-b"),
        changeBySteps(bundle.tga.points, 13, "13 sem", "usd-b"),
      ],
    }),
    metric({
      key: "rrp",
      label: FRED_SERIES.rrp.label,
      source: fredSource(FRED_SERIES.rrp.id),
      hint: "Plata estacionada en la Fed a un día. Si baja, vuelve al mercado.",
      unit: "usd-b",
      inverted: true,
      error: bundle.rrp.error,
      points: bundle.rrp.points,
      sparkKeep: DAILY_SPARK,
      changes: [
        changeByDays(bundle.rrp.points, 7, "7 d", "usd-b"),
        changeByDays(bundle.rrp.points, 30, "30 d", "usd-b"),
        changeByDays(bundle.rrp.points, 90, "90 d", "usd-b"),
      ],
    }),
    metric({
      key: "m2",
      label: FRED_SERIES.m2.label,
      source: fredSource(FRED_SERIES.m2.id),
      hint: "Dinero en circulación. Mensual: lo que importa es el interanual.",
      unit: "usd-b",
      inverted: false,
      error: bundle.m2.error,
      points: bundle.m2.points,
      sparkPoints: yearOverYearSeries(bundle.m2.points),
      sparkKeep: MONTHLY_SPARK,
      changes: [
        {
          label: "Interanual",
          abs: null,
          absUnit: "pct",
          pct: m2YearOverYear(bundle.m2.points),
        },
        {
          label: "3 m anualiz.",
          abs: null,
          absUnit: "pct",
          pct: m2ThreeMonthAnnualized(bundle.m2.points),
        },
      ],
    }),
    metric({
      key: "stablecoins",
      label: "Stablecoins",
      source: "DefiLlama · oferta total",
      hint: "Dólares tokenizados en circulación. Proxy de capital entrando a cripto.",
      unit: "usd-b",
      inverted: false,
      error: stablecoins.error,
      points: stablecoins.points,
      sparkKeep: DAILY_SPARK,
      changes: [
        changeByDays(stablecoins.points, 30, "30 d", "usd-b"),
        changeByDays(stablecoins.points, 90, "90 d", "usd-b"),
      ],
    }),
    metric({
      key: "hySpread",
      label: "Spread high yield",
      source: fredSource(FRED_SERIES.hySpread.id),
      hint: "Prima de los bonos basura. Se dispara cuando el mercado se asusta.",
      unit: "pct",
      inverted: true,
      error: bundle.hySpread.error,
      points: bundle.hySpread.points,
      sparkKeep: DAILY_SPARK,
      changes: [
        changeByDays(bundle.hySpread.points, 30, "30 d", "bp", 100),
        changeByDays(bundle.hySpread.points, 90, "90 d", "bp", 100),
      ],
    }),
    metric({
      key: "sofrIorb",
      label: "SOFR − IORB",
      source: "FRED · SOFR, IORB",
      hint: "Estrés de fondeo. Arriba de 10 pb el repo está tirante.",
      unit: "bp",
      inverted: true,
      error: stressError,
      points: stress,
      sparkKeep: DAILY_SPARK,
      changes: [
        changeByDays(stress, 30, "30 d", "bp"),
        changeByDays(stress, 90, "90 d", "bp"),
      ],
    }),
    metric({
      key: "dff",
      label: FRED_SERIES.dff.label,
      source: fredSource(FRED_SERIES.dff.id),
      hint: "La tasa de referencia efectiva. Si baja, la Fed está aflojando.",
      unit: "pct",
      inverted: true,
      error: bundle.dff.error,
      points: bundle.dff.points,
      sparkKeep: DAILY_SPARK,
      changes: [
        changeByDays(bundle.dff.points, 30, "30 d", "bp", 100),
        changeByDays(bundle.dff.points, 90, "90 d", "bp", 100),
      ],
    }),
    metric({
      key: "dxy",
      label: FRED_SERIES.dxy.label,
      source: fredSource(FRED_SERIES.dxy.id),
      hint: "Dólar contra una canasta amplia. Dólar fuerte aprieta al activo de riesgo.",
      unit: "index",
      inverted: true,
      error: bundle.dxy.error,
      points: bundle.dxy.points,
      sparkKeep: DAILY_SPARK,
      changes: [
        changeByDays(bundle.dxy.points, 30, "30 d", "index"),
        changeByDays(bundle.dxy.points, 90, "90 d", "index"),
      ],
    }),
  ];
}

function rule(label: string, met: boolean | null, detail: string): RegimeRule {
  return { label, met, detail };
}

/** ¿Hubo weeks semanas seguidas con el balance subiendo más de minB? */
function walclStreak(points: SeriesPoint[], minB: number, weeks: number): boolean | null {
  if (points.length < weeks + 1) return null;
  for (let step = 0; step < weeks; step += 1) {
    const index = points.length - 1 - step;
    if (points[index].value - points[index - 1].value <= minB) return false;
  }
  return true;
}

const REGIME_LABEL: Record<RegimeKey, string> = {
  fuerte: "Expansión fuerte / posible QE",
  expandiendo: "Expandiendo",
  neutral: "Neutral",
  contrayendo: "Contrayendo",
  "sin-datos": "Sin datos",
};

const REGIME_BLURB: Record<RegimeKey, string> = {
  fuerte:
    "La Fed está inyectando. Es el contexto en el que arrancó el tramo 2020-2021.",
  expandiendo: "La liquidez crece y el M2 acompaña. Viento a favor para el riesgo.",
  neutral: "Ni drenaje ni inyección clara. El mercado se mueve por otra cosa.",
  contrayendo: "Se está drenando liquidez. El riesgo paga peor en este régimen.",
  "sin-datos": "No hay datos suficientes para calcular el régimen.",
};

export function evaluateRegime(
  net: SeriesPoint[],
  walcl: SeriesPoint[],
  m2: SeriesPoint[],
  hySpread: SeriesPoint[],
  stress: SeriesPoint[],
): RegimeResult {
  const t = LIQUIDITY_THRESHOLDS;
  const net13 = changeBySteps(net, 13, "13 sem", "usd-b").abs;
  const net4 = changeBySteps(net, 4, "4 sem", "usd-b").abs;
  const yoy = m2YearOverYear(m2);
  const streak = walclStreak(walcl, t.strongWeeklyWalclB, t.strongWeeklyWalclWeeks);

  const hasStreak = streak === true;
  const hasNet4 = net4 != null && net4 > t.strongNet4wB;
  const strong = hasStreak || hasNet4;

  let key: RegimeKey;
  if (strong) {
    key = "fuerte";
  } else if (net13 == null) {
    key = "sin-datos";
  } else if (net13 < t.contractingNet13wB) {
    key = "contrayendo";
  } else if (net13 > t.expandingNet13wB && yoy != null && yoy > t.expandingM2YoyPct) {
    key = "expandiendo";
  } else {
    key = "neutral";
  }

  const rules: RegimeRule[] = [
    rule(
      "Liquidez neta 13 sem < " + formatDeltaUsdB(t.contractingNet13wB),
      net13 == null ? null : net13 < t.contractingNet13wB,
      net13 == null ? "sin dato" : formatDeltaUsdB(net13),
    ),
    rule(
      "Liquidez neta 13 sem > " + formatDeltaUsdB(t.expandingNet13wB),
      net13 == null ? null : net13 > t.expandingNet13wB,
      net13 == null ? "sin dato" : formatDeltaUsdB(net13),
    ),
    rule(
      "M2 interanual > " + formatPct(t.expandingM2YoyPct),
      yoy == null ? null : yoy > t.expandingM2YoyPct,
      yoy == null ? "sin dato" : formatPct(yoy),
    ),
    rule(
      "Balance Fed > " +
        formatDeltaUsdB(t.strongWeeklyWalclB) +
        " por " +
        String(t.strongWeeklyWalclWeeks) +
        " sem seguidas",
      streak,
      streak == null ? "sin dato" : hasStreak ? "racha activa" : "sin racha",
    ),
    rule(
      "Liquidez neta 4 sem > " + formatDeltaUsdB(t.strongNet4wB),
      net4 == null ? null : hasNet4,
      net4 == null ? "sin dato" : formatDeltaUsdB(net4),
    ),
  ];

  const hy = lastOf(hySpread);
  const funding = lastOf(stress);
  const hyHot = hy ? hy.value > t.stressHySpreadPct : null;
  const fundingHot = funding ? funding.value > t.stressSofrIorbBp : null;

  const stressRules: RegimeRule[] = [
    rule(
      "Spread HY > " + formatPctLevel(t.stressHySpreadPct, 0),
      hyHot,
      hy ? formatPctLevel(hy.value) : "sin dato",
    ),
    rule(
      "SOFR − IORB > " + formatBasisPoints(t.stressSofrIorbBp),
      fundingHot,
      funding ? formatBasisPoints(funding.value) : "sin dato",
    ),
  ];

  return {
    key,
    label: REGIME_LABEL[key],
    blurb: REGIME_BLURB[key],
    rules,
    stressActive: hyHot === true || fundingHot === true,
    stressRules,
  };
}

/** El gráfico arranca en 2019; los deltas usan la serie completa. */
export function trimForChart(points: SeriesPoint[]): SeriesPoint[] {
  return points.filter((point) => point.date >= LIQUIDITY_CHART_START);
}
