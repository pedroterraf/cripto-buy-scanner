// Cálculos de la pestaña Fed. Funciones puras: el fetch vive en /api/fed.

import {
  addDays,
  atOrBefore,
  formatPp,
  lastOf,
  monthLabel,
  offIndicator,
  ratioSeries,
  weekly,
  yoySeries,
} from "@/lib/crash";
import { FED_THRESHOLDS as T, type FedSeriesKey } from "@/lib/fed-config";
import type { FedPayload, FedStance } from "@/lib/fed-types";
import { formatPctLevel, formatShortDate } from "@/lib/format";
import type { SeriesResult } from "@/lib/fred";
import type { CrashIndicator, CrashStatus, SeriesPoint } from "@/lib/types";

export type FedBundle = Record<FedSeriesKey, SeriesResult>;

type Base = Pick<CrashIndicator, "key" | "label" | "source" | "inverted">;

function card(
  base: Base,
  last: SeriesPoint,
  value: string,
  [status, statusLabel]: [CrashStatus, string],
  note: string,
  spark: SeriesPoint[],
): CrashIndicator {
  return { ...base, value, date: last.date, status, statusLabel, note, history: null, spark, manual: false, error: null };
}

/** Cambio contra el dato de hace `days` días. */
function change(points: SeriesPoint[], days: number): number | null {
  const last = lastOf(points);
  const before = last ? atOrBefore(points, addDays(last.date, -days)) : null;
  return last && before ? last.value - before.value : null;
}

function lastMove(points: SeriesPoint[]): { date: string; delta: number } | null {
  for (let index = points.length - 1; index > 0; index -= 1) {
    const delta = points[index].value - points[index - 1].value;
    if (delta) return { date: points[index].date, delta };
  }
  return null;
}

function missing(...series: SeriesResult[]): string {
  return series.find((item) => item.error)?.error ?? "Sin observaciones";
}

const TITLE: Record<FedStance, string> = {
  sube: "Viene subiendo la tasa",
  baja: "Viene bajando la tasa",
  pausa: "Está en pausa",
  "sin-datos": "Sin datos",
};

export function buildFedPayload(bundle: FedBundle, now = new Date()): FedPayload {
  const upper = lastOf(bundle.upper.points);
  const lower = lastOf(bundle.lower.points);
  const rate6m = change(bundle.upper.points, 182);
  const move = lastMove(bundle.upper.points);
  const stance: FedStance =
    rate6m == null ? "sin-datos" : rate6m > 0 ? "sube" : rate6m < 0 ? "baja" : "pausa";
  const middle = upper && lower ? (upper.value + lower.value) / 2 : null;
  const pce = yoySeries(bundle.corePce.points);
  const cpi = yoySeries(bundle.cpi.points);

  return {
    generatedAt: now.toISOString(),
    stance,
    title: TITLE[stance],
    range: upper && lower ? formatPctLevel(lower.value) + " a " + formatPctLevel(upper.value) : null,
    detail: move
      ? "Último cambio: " + formatPp(move.delta) + ", vigente desde el " + formatShortDate(move.date) +
        (rate6m ? ". En 6 meses: " + formatPp(rate6m) + "." : ".")
      : "No pude leer la tasa de la Fed.",
    indicators: [
      expected(bundle, middle),
      realRate(bundle, middle, pce),
      inflation(bundle, pce, cpi),
      unemployment(bundle),
      tenYear(bundle),
      curve(bundle),
      conditions(bundle),
    ],
    buffett: buffett(bundle),
    rate: weekly(bundle.upper.points),
    reads: {
      curve: lastOf(bundle.curve.points)?.value ?? null,
      sahm: lastOf(bundle.sahm.points)?.value ?? null,
      nfci: lastOf(bundle.nfci.points)?.value ?? null,
      rate6m,
      corePce: lastOf(pce)?.value ?? null,
    },
    failed: Object.values(bundle).filter((series) => series.error).map((series) => series.id),
  };
}

function expected(bundle: FedBundle, middle: number | null): CrashIndicator {
  const base = { key: "expected", label: "Qué espera el mercado", source: "FRED · DGS2 (Tesoro a 2 años) contra la tasa de la Fed", inverted: true };
  const last = lastOf(bundle.ust2.points);
  if (!last || middle == null) return offIndicator(base, missing(bundle.ust2, bundle.upper, bundle.lower));
  const gap = last.value - middle;
  const read: [CrashStatus, string] =
    gap >= T.expectedMove ? ["vigilar", "Descuenta subas"] : gap <= -T.expectedMove ? ["margen", "Descuenta bajas"] : ["margen", "Sin grandes cambios"];
  return card(
    base, last, formatPctLevel(last.value), read,
    "El bono a 2 años rinde " + formatPp(gap) + " contra la tasa de la Fed. Suele adelantar hacia dónde va, aunque incluye algo de premio por plazo.",
    weekly(bundle.ust2.points),
  );
}

function realRate(bundle: FedBundle, middle: number | null, pce: SeriesPoint[]): CrashIndicator {
  const base = { key: "real", label: "Tasa real de la Fed", source: "FRED · DFEDTARU/L − PCEPILFE interanual", inverted: true };
  const last = lastOf(pce);
  if (!last || middle == null) return offIndicator(base, missing(bundle.corePce, bundle.upper, bundle.lower));
  const value = middle - last.value;
  const series = pce.flatMap((point) => {
    const rate = atOrBefore(bundle.upper.points, point.date);
    return rate ? [{ date: point.date, value: rate.value - 0.125 - point.value }] : [];
  });
  return card(
    base, last, formatPctLevel(value),
    value >= T.restrictiveReal ? ["vigilar", "Frena"] : ["margen", value < 0 ? "Estimula" : "Casi neutral"],
    "Lo que queda de la tasa después de la inflación. Cuanto más alta, más compite el plazo fijo con las acciones.",
    series,
  );
}

function inflation(bundle: FedBundle, pce: SeriesPoint[], cpi: SeriesPoint[]): CrashIndicator {
  const base = { key: "inflation", label: "Inflación núcleo", source: "FRED · PCEPILFE y CPIAUCSL, interanual", inverted: true };
  const last = lastOf(pce);
  if (!last) return offIndicator(base, missing(bundle.corePce));
  const general = lastOf(cpi);
  return card(
    base, last, formatPctLevel(last.value, 1),
    last.value >= T.inflationHigh ? ["alerta", "Alta"] : last.value > T.inflationTarget + 0.25 ? ["vigilar", "Sobre la meta"] : ["margen", "Cerca de la meta"],
    "La que mira la Fed; su meta es " + formatPctLevel(T.inflationTarget, 0) + ". Con inflación alta le cuesta bajar la tasa." +
      (general ? " La general (CPI) está en " + formatPctLevel(general.value, 1) + "." : ""),
    pce,
  );
}

function unemployment(bundle: FedBundle): CrashIndicator {
  const base = { key: "unemployment", label: "Desempleo", source: "FRED · UNRATE y SAHMREALTIME", inverted: true };
  const last = lastOf(bundle.unemployment.points);
  const sahm = lastOf(bundle.sahm.points);
  if (!last || !sahm) return offIndicator(base, missing(bundle.unemployment, bundle.sahm));
  return card(
    base, last, formatPctLevel(last.value, 1),
    sahm.value >= T.sahmAlert ? ["alerta", "Señal de recesión"] : sahm.value >= T.sahmWatch ? ["vigilar", "Subiendo"] : ["margen", "Sin señal de recesión"],
    "Regla de Sahm: " + formatPp(sahm.value) + ". Desde +0,50 pp el desempleo ya subió lo que suele subir en una recesión.",
    bundle.unemployment.points,
  );
}

function tenYear(bundle: FedBundle): CrashIndicator {
  const base = { key: "ust10", label: "Tesoro a 10 años", source: "FRED · DGS10", inverted: true };
  const last = lastOf(bundle.ust10.points);
  const delta = change(bundle.ust10.points, 182);
  if (!last || delta == null) return offIndicator(base, missing(bundle.ust10));
  return card(
    base, last, formatPctLevel(last.value),
    delta >= T.tenYearRise ? ["vigilar", "Presiona a la bolsa"] : ["margen", delta < 0 ? "Afloja" : "Estable"],
    formatPp(delta) + " en 6 meses. Es lo que rinde lo más seguro: cuando sube, las acciones valen menos en comparación.",
    weekly(bundle.ust10.points),
  );
}

function curve(bundle: FedBundle): CrashIndicator {
  const base = { key: "curve", label: "Curva 10 años − 3 meses", source: "FRED · T10Y3M", inverted: false };
  const last = lastOf(bundle.curve.points);
  if (!last) return offIndicator(base, missing(bundle.curve));
  const inverted = bundle.curve.points.filter((point) => point.value < 0).at(-1);
  return card(
    base, last, formatPp(last.value),
    last.value < 0 ? ["alerta", "Invertida"] : ["margen", "Normal"],
    last.value < 0
      ? "Prestar a corto paga más que a largo: apareció antes de casi todas las recesiones de EE.UU."
      : "Normal: a más plazo, más tasa." + (inverted ? " Estuvo invertida por última vez en " + monthLabel(inverted.date) + "." : ""),
    weekly(bundle.curve.points),
  );
}

function conditions(bundle: FedBundle): CrashIndicator {
  const base = { key: "nfci", label: "Condiciones financieras", source: "FRED · NFCI (Fed de Chicago), semanal", inverted: true };
  const last = lastOf(bundle.nfci.points);
  if (!last) return offIndicator(base, missing(bundle.nfci));
  return card(
    base, last, last.value.toLocaleString("es-AR", { maximumFractionDigits: 2 }),
    last.value > 0 ? ["alerta", "Crédito difícil"] : ["margen", "Crédito fácil"],
    "Resume tasas, crédito y volatilidad. Bajo cero, conseguir plata es más fácil que lo normal; sobre cero, más difícil.",
    bundle.nfci.points,
  );
}

function buffett(bundle: FedBundle): CrashIndicator {
  const base = { key: "buffett", label: "Indicador Buffett", source: "FRED · NCBEILQ027S / GDP, trimestral", inverted: true };
  // Millones sobre miles de millones: /1000 y ×100 para dejarlo en %.
  const ratio = ratioSeries(bundle.equity.points, bundle.gdp.points, 0.1);
  const last = lastOf(ratio);
  if (!last) return offIndicator(base, missing(bundle.equity, bundle.gdp));
  const rank = ratio.filter((point) => point.value < last.value).length / ratio.length;
  return card(
    base, last, formatPctLevel(last.value, 0),
    rank >= T.buffettHigh ? ["alerta", "Bolsa cara"] : rank >= T.buffettWatch ? ["vigilar", "Algo cara"] : ["margen", "Normal o barata"],
    "Lo que vale la bolsa de EE.UU. (sin financieras) contra el PBI. Más caro que " + formatPctLevel(rank * 100, 0) +
      " de los trimestres desde 1970. Sirve para esperar menos rendimiento a 10 años, no para saber cuándo cae: puede seguir caro mucho tiempo.",
    ratio.slice(-60),
  );
}
