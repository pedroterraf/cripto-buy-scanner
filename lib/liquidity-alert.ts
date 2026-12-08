// Avisos de la pestaña Liquidez. Todo se decide contra la fecha del dato, no
// contra el reloj: cada reporte semanal de la Fed y cada día de liquidación del
// Tesoro avisan a lo sumo una vez, y volver a abrir la app no repite un aviso.

import { ALERT_SEEN_KEY, LIQUIDITY_ALERT } from "@/lib/liquidity-config";
import { formatDeltaUsdB, formatShortDate } from "@/lib/format";
import type { LiquidityPayload, RegimeKey, TreasuryDay } from "@/lib/types";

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
  /** Último día de liquidación del Tesoro ya avisado, o null. */
  treasuryDate: string | null;
}

const TREASURY_PREFIX = "tesoro:";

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
      treasuryDate: typeof parsed.treasuryDate === "string" ? parsed.treasuryDate : null,
    };
  } catch {
    return null;
  }
}

/**
 * Da por visto el estado de la Fed y, del Tesoro, solo lo que ya se mostró:
 * el aviso actual si era del Tesoro, o todo lo anunciado cuando `all` (se abrió
 * la pestaña y el bloque del Tesoro está a la vista). Así un aviso del Tesoro
 * que esperaba detrás de uno de la Fed no se pierde al cerrar la barra.
 */
export function writeSeen(
  payload: LiquidityPayload,
  shown: LiquidityAlert | null,
  all: boolean,
): void {
  const dataDate = dataDateOf(payload);
  if (!dataDate) return;
  const previous = readSeen()?.treasuryDate ?? null;
  let treasuryDate = previous;
  if (all) {
    treasuryDate = payload.treasury.forecastUntil ?? previous;
  } else if (shown?.id.startsWith(TREASURY_PREFIX)) {
    treasuryDate = shown.id.slice(TREASURY_PREFIX.length);
  }
  if (previous && treasuryDate && treasuryDate < previous) treasuryDate = previous;
  const seen: AlertSeen = {
    dataDate,
    regime: payload.regime.key,
    stress: payload.regime.stressActive,
    treasuryDate,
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
 */
function buildFedAlert(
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

function treasuryDetail(day: TreasuryDay): string {
  const parts: string[] = [];
  if (Math.abs(day.bills) >= 1) parts.push("letras " + formatDeltaUsdB(day.bills));
  if (Math.abs(day.coupons) >= 1) parts.push("bonos " + formatDeltaUsdB(day.coupons));
  const split = parts.length ? " (" + parts.join(", ") + ")" : "";
  return "Vence más deuda de la que vende: entra liquidez al mercado" + split + ".";
}

/**
 * El Tesoro anunció un día en que devuelve dólares por encima del umbral.
 * Avisa del más cercano que todavía no se avisó; hoy cuenta, ayer no.
 */
function buildTreasuryAlert(
  payload: LiquidityPayload,
  seen: AlertSeen | null,
): LiquidityAlert | null {
  const already = seen?.treasuryDate ?? "";
  const day = payload.treasury.upcoming.find(
    (item) => item.date > already && item.net >= LIQUIDITY_ALERT.treasuryReturnDayB,
  );
  if (!day) return null;
  return {
    id: TREASURY_PREFIX + day.date,
    level: "info",
    title:
      "El Tesoro devuelve " + formatDeltaUsdB(day.net) + " el " + formatShortDate(day.date),
    detail: treasuryDetail(day),
  };
}

/**
 * Un aviso a la vez: primero la Fed (lo que ya pasó y mueve el régimen), después
 * el Tesoro (lo anunciado que viene). Sin nada de eso, no molesta.
 */
export function buildAlert(
  payload: LiquidityPayload,
  seen: AlertSeen | null,
): LiquidityAlert | null {
  return buildFedAlert(payload, seen) ?? buildTreasuryAlert(payload, seen);
}
