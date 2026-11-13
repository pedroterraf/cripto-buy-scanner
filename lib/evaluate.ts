import { POINT_PAD, SELL_EXIT_PCT } from "@/lib/constants";
import { formatPrice, formatZoneRange } from "@/lib/format";
import type { PriceZone, ScanRow, SellLevel, TakeProfit, TokenPlan, WaitSort } from "@/lib/types";

function dropPercent(spot: number, target: number): number {
  return ((spot - target) / spot) * 100;
}

function ceilingPad(price: number): number {
  return Math.max(Math.abs(price) * POINT_PAD, 1e-8);
}

function atOrBelowCeiling(spot: number, zone: PriceZone): boolean {
  return spot <= zone.high + ceilingPad(zone.high);
}

function activeBuyZone(token: TokenPlan, spot: number): PriceZone | null {
  let current: PriceZone | null = null;
  for (const zone of token.zones) {
    if (!atOrBelowCeiling(spot, zone)) break;
    current = zone;
  }
  if (!current) return null;
  const floor = token.zones[token.zones.length - 1];
  if (current === floor && spot < floor.low - ceilingPad(floor.low)) return null;
  return current;
}

/** % del plan que la escalera no asigna: la reserva de la regla de 1 zona (70/30). */
function reservePercent(token: TokenPlan): number {
  const spent = token.zones.reduce((sum, zone) => sum + zone.pct, 0);
  return Math.max(0, Math.round(100 - spent));
}

/** Margen hasta la invalidación, en % del spot. */
function invalidationGap(token: TokenPlan, spot: number): number | null {
  if (token.invalidation == null || spot <= 0) return null;
  return ((spot - token.invalidation) / spot) * 100;
}

function averageBuyPrice(zones: PriceZone[]): number {
  const weight = zones.reduce((sum, zone) => sum + zone.pct, 0);
  if (weight <= 0) return 0;
  return (
    zones.reduce((sum, zone) => sum + ((zone.low + zone.high) / 2) * zone.pct, 0) / weight
  );
}

function takeProfitLevel(tps: TakeProfit[], spot: number): SellLevel | null {
  const ordered = [...tps].sort((a, b) => b.price - a.price);
  for (const tp of ordered) {
    if (spot >= tp.price) return tp.label;
  }
  return null;
}

function opportunityRatio(row: ScanRow): number {
  if (row.spot <= 0) return Number.POSITIVE_INFINITY;
  const average = averageBuyPrice(row.token.zones);
  if (average <= 0) return Number.POSITIVE_INFINITY;
  return row.spot / average;
}

function sellPriority(level: SellLevel | undefined): number {
  if (level === "TP3") return 0;
  if (level === "TP2") return 1;
  return 2;
}

function sellExtension(row: ScanRow): number {
  const tp = row.token.tps.find((item) => item.label === row.sellLevel);
  if (!tp || tp.price <= 0) return 0;
  return (row.spot - tp.price) / tp.price;
}

function buyZoneDepth(row: ScanRow): number {
  if (!row.active) return -1;
  return row.token.zones.findIndex(
    (zone) =>
      zone.label === row.active?.label &&
      zone.low === row.active.low &&
      zone.high === row.active.high,
  );
}

function nextBuyZone(row: ScanRow): PriceZone | undefined {
  return row.token.zones.find((zone) => !atOrBelowCeiling(row.spot, zone));
}

function distanceToBuy(row: ScanRow): number {
  if (row.spot <= 0) return Number.POSITIVE_INFINITY;
  const next = nextBuyZone(row);
  if (!next) return Number.POSITIVE_INFINITY;
  return dropPercent(row.spot, next.high);
}

function distanceToSell(row: ScanRow): number {
  if (row.spot <= 0) return Number.POSITIVE_INFINITY;
  const tp1 = row.token.tps.find((item) => item.label === "TP1") ?? row.token.tps[0];
  if (!tp1 || tp1.price <= 0) return Number.POSITIVE_INFINITY;
  if (row.spot >= tp1.price) return 0;
  return ((tp1.price - row.spot) / row.spot) * 100;
}

function sortGroup(row: ScanRow): number {
  if (row.spot <= 0) return 5;
  if (row.status === "sell") return 0;
  if (row.status === "buy") return 1;
  if (row.status === "dead") return 4;
  // Debajo de la escalera y sobre INV: no es "esperar", va pegado a las compras.
  if (row.belowLadder) return 2;
  return 3;
}

export function assignRelativeStars(rows: ScanRow[]): ScanRow[] {
  return rows.map((row) => {
    if (row.spot <= 0 || row.status === "dead") {
      return { ...row, stars: 1 };
    }
    return { ...row, stars: row.token.cycleFit };
  });
}

export function compareScanRows(a: ScanRow, b: ScanRow, waitSort: WaitSort = "buy"): number {
  const groupA = sortGroup(a);
  const groupB = sortGroup(b);
  if (groupA !== groupB) return groupA - groupB;
  if (a.status === "sell" && b.status === "sell") {
    const level = sellPriority(a.sellLevel) - sellPriority(b.sellLevel);
    if (level !== 0) return level;
    const stretch = sellExtension(b) - sellExtension(a);
    if (stretch !== 0) return stretch;
    return a.ticker.localeCompare(b.ticker);
  }
  if (a.status === "buy" && b.status === "buy") {
    const depth = buyZoneDepth(b) - buyZoneDepth(a);
    if (depth !== 0) return depth;
    const ratio = opportunityRatio(a) - opportunityRatio(b);
    if (ratio !== 0) return ratio;
    return a.ticker.localeCompare(b.ticker);
  }
  if (a.belowLadder && b.belowLadder) {
    // Más colchón hasta INV primero: el que está pegado al stop es el más frágil.
    const cushion = (b.invGap ?? -Infinity) - (a.invGap ?? -Infinity);
    if (cushion !== 0) return cushion;
    return a.ticker.localeCompare(b.ticker);
  }
  const wait =
    waitSort === "sell"
      ? distanceToSell(a) - distanceToSell(b)
      : distanceToBuy(a) - distanceToBuy(b);
  if (wait !== 0) return wait;
  return a.ticker.localeCompare(b.ticker);
}

export function evaluateToken(token: TokenPlan, spot: number): ScanRow {
  const sellLevel = takeProfitLevel(token.tps, spot);
  if (sellLevel) {
    const tp = token.tps.find((item) => item.label === sellLevel);
    const isFinal = sellLevel === "TP3";
    return {
      ticker: token.ticker,
      spot,
      digits: token.digits,
      token,
      status: "sell",
      sellLevel,
      badge: isFinal ? "Euforia" : "Vender",
      fill: "Salir " + SELL_EXIT_PCT[sellLevel] + "%",
      detail: isFinal
        ? "En TP3 " +
          formatPrice(tp?.price ?? spot, token.digits) +
          ". Trailing semanal. Máxima atención."
        : "En " +
          sellLevel +
          " " +
          formatPrice(tp?.price ?? spot, token.digits) +
          ". Ejecutar el tramo de venta.",
      stars: 1,
    };
  }

  if (token.invalidation != null && spot < token.invalidation) {
    return {
      ticker: token.ticker,
      spot,
      digits: token.digits,
      token,
      status: "dead",
      badge: "Invalidado",
      fill: "0%",
      detail: "Debajo de " + formatPrice(token.invalidation, token.digits) + ". No promediar.",
      stars: 1,
    };
  }

  const zone = activeBuyZone(token, spot);
  if (zone) {
    return {
      ticker: token.ticker,
      spot,
      digits: token.digits,
      token,
      status: "buy",
      badge: "Compra",
      fill: "Llenar " + zone.pct + "%",
      detail: zone.label + " " + formatZoneRange(zone, token.digits) + ". Solo ese tramo.",
      active: zone,
      stars: 1,
    };
  }

  const next = token.zones.find((item) => !atOrBelowCeiling(spot, item));
  if (next) {
    return {
      ticker: token.ticker,
      spot,
      digits: token.digits,
      token,
      status: "wait",
      badge: "Esperar",
      fill: "Falta −" + dropPercent(spot, next.high).toFixed(1) + "%",
      detail:
        "Próxima compra " + formatZoneRange(next, token.digits) + " (" + next.pct + "%).",
      stars: 1,
    };
  }

  const floor = token.zones[token.zones.length - 1];
  const reserve = reservePercent(token);
  const gap = invalidationGap(token, spot);
  const pierced = "Perforó " + formatPrice(floor.low, token.digits) + ". ";
  const stop =
    token.invalidation == null
      ? "Sin INV escrita: no hay stop, no cazar."
      : "INV " +
        formatPrice(token.invalidation, token.digits) +
        " a −" +
        (gap ?? 0).toFixed(1) +
        "% (cierre semanal, no mecha).";

  // Regla del plan: si perfora la última zona y el semanal no cierra bajo INV,
  // entra la reserva que la escalera dejó sin asignar.
  if (token.invalidation != null && reserve > 0) {
    return {
      ticker: token.ticker,
      spot,
      digits: token.digits,
      token,
      status: "buy",
      badge: "Reserva",
      fill: "Llenar " + reserve + "%",
      detail: pierced + "Reserva del plan mientras aguante. " + stop,
      belowLadder: true,
      reservePct: reserve,
      invGap: gap,
      stars: 1,
    };
  }

  return {
    ticker: token.ticker,
    spot,
    digits: token.digits,
    token,
    status: "wait",
    badge: "Bajo plan",
    fill: token.invalidation == null ? "0% ahora" : "INV −" + (gap ?? 0).toFixed(1) + "%",
    detail:
      pierced +
      (reserve > 0
        ? "Queda " + reserve + "% sin asignar. "
        : "La escalera ya asignó el 100% arriba: no queda tramo. ") +
      stop,
    belowLadder: true,
    reservePct: reserve,
    invGap: gap,
    stars: 1,
  };
}
