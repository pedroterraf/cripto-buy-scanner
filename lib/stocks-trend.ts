// Sin imports de valores: los scripts de la lista lo corren directo con Node.

import type { DatedValue } from "@/lib/stocks-types";

const YEAR_MS = 365.25 * 86_400_000;

export interface Trend {
  rising: boolean;
  latest: DatedValue;
  /** El cierre de hace unos 5 años, o el más viejo si hay menos historia. */
  before: DatedValue;
}

/**
 * Lo que en la clase se mira en las barras anuales: ¿viene creciendo? Sube si el
 * último dato supera al de hace 5 años (o al más viejo que haya, con 3 como
 * mínimo) y al promedio de los 3 cierres previos.
 * Un año malo en el medio no la descarta; estancarse o caer, sí.
 */
export function trendOf(years: DatedValue[], now: DatedValue | null = null): Trend | null {
  const last = years.at(-1);
  if (!last) return null;
  const points = now && now.end > last.end ? [...years, now] : years;
  const latest = points[points.length - 1];
  const prior = points.slice(0, -1);
  const age = (point: DatedValue) => (Date.parse(latest.end) - Date.parse(point.end)) / YEAR_MS;
  const before = prior.filter((point) => age(point) >= 2.9 && age(point) <= 6.1)
    .sort((a, b) => Math.abs(age(a) - 5) - Math.abs(age(b) - 5))[0];
  if (!before || prior.length < 3) return null;
  const recent = prior.slice(-3).reduce((sum, point) => sum + point.value, 0) / 3;
  return { rising: latest.value > before.value && latest.value > recent, latest, before };
}
