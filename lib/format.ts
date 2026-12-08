import type { PriceZone } from "@/lib/types";

export function formatPrice(value: number, digits: number): string {
  return value.toLocaleString("es-AR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatZoneRange(zone: PriceZone, digits: number): string {
  if (zone.low === zone.high) return formatPrice(zone.low, digits);
  return formatPrice(zone.low, digits) + "–" + formatPrice(zone.high, digits);
}

export function formatUtcDay(ms: number): string {
  const date = new Date(ms);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatMonthYear(time: string): string {
  const date = new Date(time + "T00:00:00Z");
  return date.toLocaleDateString("es-AR", { month: "short", year: "numeric" });
}

/** Espacio duro: mantiene pegados el número y su unidad al romper línea. */
const NBSP = "\u00a0";

function withSign(value: number, body: string): string {
  return value > 0 ? "+" + body : body;
}

function localeNumber(value: number, digits: number): string {
  return value.toLocaleString("es-AR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/**
 * Valor grande en USD. Entra en miles de millones; sobre 1000 pasa a billones.
 * Se compara el valor ya redondeado para no mostrar nunca "1.000 mil M".
 */
export function formatUsdBillions(value: number): string {
  const size = Math.abs(value);
  if (Math.round(size) >= 1000) {
    return "US$" + NBSP + localeNumber(value / 1000, 2) + NBSP + "B";
  }
  const digits = size < 10 ? 1 : 0;
  return "US$" + NBSP + localeNumber(value, digits) + NBSP + "mil" + NBSP + "M";
}

/** Variación en miles de millones de USD, siempre con signo. */
export function formatDeltaUsdB(value: number): string {
  const digits = Math.abs(value) >= 100 ? 0 : 1;
  return withSign(value, localeNumber(value, digits) + NBSP + "mil" + NBSP + "M");
}

export function formatPct(value: number, digits = 1): string {
  return withSign(value, localeNumber(value, digits) + "%");
}

/** Porcentaje como nivel (un spread, una tasa): sin signo de más. */
export function formatPctLevel(value: number, digits = 2): string {
  return localeNumber(value, digits) + "%";
}

export function formatBasisPoints(value: number): string {
  return withSign(value, localeNumber(value, 0) + NBSP + "pb");
}

export function formatIndexLevel(value: number): string {
  return localeNumber(value, 2);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso + "T00:00:00Z");
  return date.toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Monto en millones de USD: "US$ 46 M" o, desde 1.000, "US$ 1,43 mil M". */
export function formatUsdMillions(valueM: number): string {
  if (Math.abs(valueM) >= 1000) {
    return "US$" + NBSP + localeNumber(valueM / 1000, 2) + NBSP + "mil" + NBSP + "M";
  }
  const digits = Math.abs(valueM) < 10 ? 1 : 0;
  return "US$" + NBSP + localeNumber(valueM, digits) + NBSP + "M";
}

/** Múltiplo: "7,7×", "68×", "5.067×". */
export function formatMultiple(value: number): string {
  return localeNumber(value, value < 10 ? 1 : 0) + "×";
}
