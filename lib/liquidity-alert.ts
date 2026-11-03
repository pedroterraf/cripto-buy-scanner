// Avisos de la pestaña Liquidez. Todo se decide contra la fecha del dato de la
// Fed, no contra el reloj: cada reporte semanal avisa a lo sumo una vez, y
// volver a abrir la app no repite un aviso ya visto.

import { ALERT_SEEN_KEY, LIQUIDITY_ALERT } from "@/lib/liquidity-config";
import { formatDeltaUsdB, formatShortDate } from "@/lib/format";
import type { LiquidityPayload, RegimeKey } from "@/lib/types";

export type AlertLevel = "strong" | "warn" | "info";

export interface LiquidityAlert {
  /** Identidad del aviso: mismo id, mismo aviso. */
  id: string;
  level: AlertLevel;
  title: string;
  detail: string;
}

export interface AlertSeen {
  /** Fecha del último dato de la Fed ya visto. */
  dataDate: string;
  regime: RegimeKey;
  stress: boolean;
}

function readNumber(payload: LiquidityPayload, key: string, label: string): number | null {
  const metric = payload.metrics.find((item) => item.key === key);
  if (!metric || metric.error) return null;
  const change = metric.changes.find((item) => item.label === label);
  return change?.abs ?? null;
}

function dataDateOf(payload: LiquidityPayload): string | null {
  const net = payload.metrics.find((item) => item.key === "net");
  if (net?.date) return net.date;
  return payload.netLiquidity.at(-1)?.date ?? null;
}

export function readSeen(): AlertSeen | null {
  try {
    const raw = window.localStorage.getItem(ALERT_SEEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AlertSeen>;
    if (typeof parsed?.dataDate !== "string" || typeof parsed?.regime !== "string") {
      return null;
    }
    return {
      dataDate: parsed.dataDate,
      regime: parsed.regime as RegimeKey,
      stress: Boolean(parsed.stress),
    };
  } catch {
    return null;
  }
}

export function writeSeen(payload: LiquidityPayload): void {
  const dataDate = dataDateOf(payload);
  if (!dataDate) return;
  const seen: AlertSeen = {
    dataDate,
    regime: payload.regime.key,
    stress: payload.regime.stressActive,
  };
  try {
    window.localStorage.setItem(ALERT_SEEN_KEY, JSON.stringify(seen));
  } catch {
    return;
  }
}

const LOUD: readonly string[] = LIQUIDITY_ALERT.loudRegimes;

/** De peor a mejor, para saber si el cambio de régimen es buena o mala noticia. */
const REGIME_RANK: Record<RegimeKey, number> = {
  "sin-datos": 0,
  contrayendo: 1,
  neutral: 2,
  expandiendo: 3,
  fuerte: 4,
};

/**
 * Qué amerita avisar, en orden de importancia:
 * 1. cambió el régimen,
 * 2. se encendió el estrés de mercado,
 * 3. llegó un reporte nuevo con un salto grande aunque el cartel no se mueva.
 * Sin nada de eso, no molesta.
 */
export function buildAlert(
  payload: LiquidityPayload,
  seen: AlertSeen | null,
): LiquidityAlert | null {
  const regime = payload.regime;
  if (regime.key === "sin-datos") return null;
  const dataDate = dataDateOf(payload);
  if (!dataDate) return null;
  const fecha = formatShortDate(dataDate);

  // Primera vez en este navegador: solo hablamos si está pasando algo grande.
  if (!seen) {
    if (LOUD.includes(regime.key)) {
      return {
        id: "inicio:" + regime.key + ":" + dataDate,
        level: regime.key === "fuerte" ? "strong" : "info",
        title: "Liquidez: " + regime.label,
        detail: "Dato de la Fed del " + fecha + ".",
      };
    }
    if (regime.stressActive) {
      return {
        id: "inicio:estres:" + dataDate,
        level: "warn",
        title: "Estrés de mercado encendido",
        detail: "Suele aparecer antes de un QE. Dato del " + fecha + ".",
      };
    }
    return null;
  }

  if (regime.key !== seen.regime) {
    const mejora = REGIME_RANK[regime.key] > REGIME_RANK[seen.regime];
    return {
      id: "regimen:" + seen.regime + ">" + regime.key + ":" + dataDate,
      level: regime.key === "fuerte" ? "strong" : mejora ? "info" : "warn",
      title: "La liquidez pasó a " + regime.label,
      detail: regime.blurb + " Dato del " + fecha + ".",
    };
  }

  if (regime.stressActive && !seen.stress) {
    return {
      id: "estres:" + dataDate,
      level: "warn",
      title: "Se encendió el estrés de mercado",
      detail: "Suele aparecer antes de un QE. Dato del " + fecha + ".",
    };
  }

  // Reporte nuevo: avisamos solo si el movimiento es grande.
  if (dataDate > seen.dataDate) {
    const net = readNumber(payload, "net", "1 sem");
    if (net != null && Math.abs(net) >= LIQUIDITY_ALERT.weeklyNetJumpB) {
      return {
        id: "salto-neta:" + dataDate,
        level: net > 0 ? "info" : "warn",
        title: "Liquidez neta " + formatDeltaUsdB(net) + " en la semana",
        detail: "Reporte de la Fed del " + fecha + ". El régimen sigue en " + regime.label + ".",
      };
    }
    const walcl = readNumber(payload, "walcl", "1 sem");
    if (walcl != null && Math.abs(walcl) >= LIQUIDITY_ALERT.weeklyWalclJumpB) {
      return {
        id: "salto-balance:" + dataDate,
        level: walcl > 0 ? "info" : "warn",
        title: "Balance de la Fed " + formatDeltaUsdB(walcl) + " en la semana",
        detail: "Reporte del " + fecha + ". Tres semanas así prenden el semáforo.",
      };
    }
  }

  return null;
}
