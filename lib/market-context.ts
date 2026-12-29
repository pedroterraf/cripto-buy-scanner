// Contexto de mercado para Índices: junta lo que dicen Liquidez, Crash y Fed.

import type { FedPayload } from "@/lib/fed-types";
import type { IndexRow } from "@/lib/indices-types";
import { formatPctLevel } from "@/lib/format";
import type { CrashPayload, LiquidityPayload, RegimeRule } from "@/lib/types";

export type ContextLevel = "favorable" | "mixto" | "adverso" | "sin-datos";

export interface MarketContext {
  level: ContextLevel;
  /** met = a favor de entrar. */
  signals: RegimeRule[];
  good: number;
  known: number;
}

/** Con menos señales leídas no se opina. */
const MIN_KNOWN = 4;

const pp = (value: number) => value.toLocaleString("es-AR", { maximumFractionDigits: 2 }) + " pp";

export function readContext(
  liquidity: LiquidityPayload | null,
  crash: CrashPayload | null,
  fed: FedPayload | null,
): MarketContext {
  const regime = liquidity && liquidity.regime.key !== "sin-datos" ? liquidity.regime : null;
  const stressKnown = liquidity?.regime.stressRules.some((rule) => rule.met != null) ?? false;
  const prediction = crash && crash.prediction.phase !== "sin-datos" ? crash.prediction : null;
  const reads = fed?.reads;
  const signal = (label: string, met: boolean | null, detail: string): RegimeRule => ({
    label,
    met,
    detail: met == null ? "sin dato" : detail,
  });

  const signals = [
    signal("La liquidez no se está contrayendo", regime ? regime.key !== "contrayendo" : null, regime?.label ?? ""),
    signal(
      "Sin estrés en el crédito",
      liquidity && stressKnown ? !liquidity.regime.stressActive : null,
      liquidity?.regime.stressActive ? "estrés encendido" : "tranquilo",
    ),
    signal("Conseguir crédito es fácil", reads?.nfci == null ? null : reads.nfci <= 0, "NFCI " + (reads?.nfci ?? 0).toLocaleString("es-AR", { maximumFractionDigits: 2 })),
    signal("La curva de tasas no está invertida", reads?.curve == null ? null : reads.curve >= 0, pp(reads?.curve ?? 0)),
    signal("El desempleo no avisa recesión", reads?.sahm == null ? null : reads.sahm < 0.5, "Sahm " + pp(reads?.sahm ?? 0)),
    signal(
      "La Fed no está subiendo la tasa",
      reads?.rate6m == null ? null : reads.rate6m <= 0,
      (reads?.rate6m ?? 0) > 0 ? "+" + pp(reads?.rate6m ?? 0) + " en 6 meses" : (fed?.range ?? ""),
    ),
    signal(
      "Fuera de la ventana de crash",
      prediction ? prediction.phase !== "dentro" : null,
      prediction?.range ?? prediction?.label ?? "",
    ),
  ];
  const known = signals.filter((item) => item.met != null).length;
  const good = signals.filter((item) => item.met).length;
  const share = known ? good / known : 0;
  const level: ContextLevel =
    known < MIN_KNOWN ? "sin-datos" : share >= 0.8 ? "favorable" : share > 0.5 ? "mixto" : "adverso";
  return { level, signals, good, known };
}

export type MomentKey = "oferta" | "bueno" | "de-a-poco" | "riesgoso";

export interface Moment {
  key: MomentKey;
  label: string;
  why: string;
}

const RANK: Record<MomentKey, number> = { oferta: 0, bueno: 1, "de-a-poco": 2, riesgoso: 3 };

/** Primero el momento; a igual momento, el que más veces subió a 12 meses. */
export function compareMoments(a: { row: IndexRow; moment: Moment }, b: { row: IndexRow; moment: Moment }): number {
  return RANK[a.moment.key] - RANK[b.moment.key] || b.row.always.winRate - a.row.always.winRate;
}

/**
 * Regla fija y simple a propósito: una nota calculada con la historia de cada
 * índice no acertó al probarla hacia atrás (29/12/2026).
 */
export function momentOf(row: IndexRow, context: ContextLevel): Moment {
  if (!row.solid) {
    const rate = formatPctLevel(row.always.winRate * 100, 0);
    return {
      key: "riesgoso",
      label: "Solo como complemento",
      why:
        row.always.winRate >= 0.7
          ? "Tiene poca historia para confiar en sus números."
          : "Entrando en cualquier momento, un año después subió solo " + rate + " de las veces.",
    };
  }
  if (row.situation === "caida") {
    return {
      key: "oferta",
      label: "Muy buen momento",
      why: "Está 20% o más bajo su máximo. En los índices firmes, así empezaron los mejores años. Puede seguir cayendo: conviene en partes.",
    };
  }
  if (row.situation === "abajo") {
    return {
      key: "de-a-poco",
      label: "De a poco",
      why:
        "Está bajo su promedio de 40 semanas y todavía sin gran descuento. " +
        (row.similar && row.similar.bad >= row.always.bad
          ? "A este índice no le fue peor así, pero a otros sí: ante la duda, en partes."
          : "Así, los años malos fueron peores que lo normal: conviene entrar en partes."),
    };
  }
  if (context === "adverso") {
    return {
      key: "de-a-poco",
      label: "De a poco",
      why: "Viene en alza, pero la mayoría de las señales del contexto está en contra.",
    };
  }
  return {
    key: "bueno",
    label: "Buen momento",
    why:
      "Está sobre su promedio de 40 semanas." +
      (row.similar && row.similar.bad > row.always.bad ? " Así, los años malos fueron más suaves que lo normal." : ""),
  };
}
