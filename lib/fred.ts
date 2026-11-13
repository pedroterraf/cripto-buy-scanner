// Solo servidor: usa FRED_API_KEY. No importar desde un componente cliente.

import {
  FRED_OBSERVATIONS_URL,
  FRED_SERIES,
  LIQUIDITY_FETCH_START,
  LIQUIDITY_REVALIDATE_SECONDS,
  STABLECOINS_URL,
  type FredKey,
} from "@/lib/liquidity-config";
import type { SeriesPoint } from "@/lib/types";

export interface SeriesResult {
  id: string;
  points: SeriesPoint[];
  error: string | null;
}

export type FredBundle = Record<FredKey, SeriesResult>;

interface FredObservation {
  date: string;
  value: string;
}

/** FRED manda "." cuando no hay dato para esa fecha. */
function readObservations(payload: unknown, toBillions: number): SeriesPoint[] {
  if (!payload || typeof payload !== "object") return [];
  const list = (payload as { observations?: FredObservation[] }).observations;
  if (!Array.isArray(list)) return [];
  const points: SeriesPoint[] = [];
  for (const item of list) {
    if (!item || typeof item.date !== "string") continue;
    const value = Number(item.value);
    if (!Number.isFinite(value)) continue;
    points.push({ date: item.date, value: value * toBillions });
  }
  points.sort((a, b) => a.date.localeCompare(b.date));
  return points;
}

/**
 * Una serie de FRED desde `start`, multiplicada por `scale`. Cacheada 6 h por
 * el fetch de Next. Nunca tira: si falla vuelve vacía con su error.
 */
export async function fetchFredSeries(
  id: string,
  apiKey: string,
  start: string,
  scale = 1,
): Promise<SeriesResult> {
  const url =
    FRED_OBSERVATIONS_URL +
    "?series_id=" +
    id +
    "&api_key=" +
    encodeURIComponent(apiKey) +
    "&file_type=json&observation_start=" +
    start;

  try {
    const response = await fetch(url, {
      next: { revalidate: LIQUIDITY_REVALIDATE_SECONDS },
    });
    if (!response.ok) {
      return { id, points: [], error: "FRED " + response.status };
    }
    const points = readObservations(await response.json(), scale);
    if (!points.length) {
      return { id, points: [], error: "Sin observaciones" };
    }
    return { id, points, error: null };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "red";
    return { id, points: [], error: message };
  }
}

function fetchSeries(key: FredKey, apiKey: string): Promise<SeriesResult> {
  const config = FRED_SERIES[key];
  return fetchFredSeries(config.id, apiKey, LIQUIDITY_FETCH_START, config.toBillions);
}

/** Una serie que falla no tumba al resto: cada una vuelve con su propio error. */
export async function fetchFredBundle(apiKey: string): Promise<FredBundle> {
  const keys = Object.keys(FRED_SERIES) as FredKey[];
  const results = await Promise.all(keys.map((key) => fetchSeries(key, apiKey)));
  const bundle = {} as FredBundle;
  keys.forEach((key, index) => {
    bundle[key] = results[index];
  });
  return bundle;
}

interface LlamaPoint {
  date: string;
  totalCirculatingUSD?: Record<string, number>;
}

/**
 * DefiLlama devuelve un array diario con `date` en segundos Unix (string) y
 * `totalCirculatingUSD` desglosado por moneda de anclaje, ya valuado en USD.
 * Sumamos todos los anclajes para la oferta total.
 */
export async function fetchStablecoinSupply(): Promise<SeriesResult> {
  try {
    const response = await fetch(STABLECOINS_URL, {
      next: { revalidate: LIQUIDITY_REVALIDATE_SECONDS },
    });
    if (!response.ok) {
      return { id: "DefiLlama", points: [], error: "DefiLlama " + response.status };
    }
    const data: unknown = await response.json();
    if (!Array.isArray(data)) {
      return { id: "DefiLlama", points: [], error: "Formato inesperado" };
    }
    const points: SeriesPoint[] = [];
    for (const raw of data as LlamaPoint[]) {
      const seconds = Number(raw?.date);
      const totals = raw?.totalCirculatingUSD;
      if (!Number.isFinite(seconds) || !totals) continue;
      let sum = 0;
      for (const value of Object.values(totals)) {
        if (typeof value === "number" && Number.isFinite(value)) sum += value;
      }
      if (sum <= 0) continue;
      points.push({
        date: new Date(seconds * 1000).toISOString().slice(0, 10),
        value: sum / 1e9,
      });
    }
    points.sort((a, b) => a.date.localeCompare(b.date));
    if (!points.length) {
      return { id: "DefiLlama", points: [], error: "Sin observaciones" };
    }
    return { id: "DefiLlama", points, error: null };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "red";
    return { id: "DefiLlama", points: [], error: message };
  }
}
