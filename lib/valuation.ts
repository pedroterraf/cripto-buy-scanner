// Solo servidor. Market cap (CoinGecko) contra revenue anual (DefiLlama) por token,
// comparado con la mediana de su grupo (redes o apps).

import { TOKENS } from "@/lib/tokens";
import {
  COINGECKO_MARKETS_URL,
  LLAMA_FEES_SUMMARY_URL,
  MCAP_REVALIDATE_SECONDS,
  MIN_REVENUE_M,
  PROJECT_META,
  REVENUE_REVALIDATE_SECONDS,
  VALUATION_BANDS,
} from "@/lib/valuation-config";
import type { ValuationPayload, ValuationRow } from "@/lib/types";

interface Market {
  mcapM: number | null;
  fdvM: number | null;
}

interface Revenue {
  total1yM: number | null;
  total30dM: number | null;
}

function millions(value: unknown): number | null {
  const n = Number(value);
  return value == null || !Number.isFinite(n) ? null : n / 1e6;
}

/** Un solo pedido para todos los tokens. */
async function fetchMarkets(ids: string[]): Promise<Map<string, Market>> {
  const url =
    COINGECKO_MARKETS_URL + "?vs_currency=usd&per_page=250&ids=" + ids.join(",");
  const response = await fetch(url, { next: { revalidate: MCAP_REVALIDATE_SECONDS } });
  if (!response.ok) throw new Error("CoinGecko " + response.status);
  const body: unknown = await response.json();
  if (!Array.isArray(body)) throw new Error("CoinGecko: formato inesperado");
  const out = new Map<string, Market>();
  for (const coin of body as Record<string, unknown>[]) {
    out.set(String(coin.id), {
      mcapM: millions(coin.market_cap),
      fdvM: millions(coin.fully_diluted_valuation),
    });
  }
  return out;
}

/** dataType: dailyRevenue (al protocolo) o dailyHoldersRevenue (al holder). */
async function fetchRevenue(slug: string, dataType: string): Promise<Revenue | null> {
  const url =
    LLAMA_FEES_SUMMARY_URL +
    encodeURIComponent(slug) +
    "?dataType=" +
    dataType +
    "&excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true";
  try {
    const response = await fetch(url, {
      next: { revalidate: REVENUE_REVALIDATE_SECONDS },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    return { total1yM: millions(body.total1y), total30dM: millions(body.total30d) };
  } catch {
    return null;
  }
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function bandOf(vsGroup: number): (typeof VALUATION_BANDS)[number] {
  return VALUATION_BANDS.find((band) => vsGroup <= band.upTo) ?? VALUATION_BANDS[VALUATION_BANDS.length - 1];
}

export async function buildValuation(): Promise<ValuationPayload> {
  const tickers = TOKENS.map((token) => token.ticker).filter((ticker) => PROJECT_META[ticker]);
  const failed: string[] = [];

  const marketsPromise = fetchMarkets(tickers.map((ticker) => PROJECT_META[ticker].gecko)).catch(
    (caught: unknown) => {
      failed.push(caught instanceof Error ? caught.message : "CoinGecko");
      return new Map<string, Market>();
    },
  );
  const revenuePromise = Promise.all(
    tickers.map(async (ticker) => {
      const slug = PROJECT_META[ticker].llama;
      if (!slug) return { revenue: null, holders: null };
      const [revenue, holders] = await Promise.all([
        fetchRevenue(slug, "dailyRevenue"),
        fetchRevenue(slug, "dailyHoldersRevenue"),
      ]);
      return { revenue, holders };
    }),
  );
  const [markets, revenues] = await Promise.all([marketsPromise, revenuePromise]);

  const rows: ValuationRow[] = tickers.map((ticker, index) => {
    const meta = PROJECT_META[ticker];
    const market = markets.get(meta.gecko);
    const { revenue, holders } = revenues[index];
    const revenue1yM = revenue?.total1yM ?? null;
    const mcapM = market?.mcapM ?? null;

    let note: string | null = null;
    if (!meta.llama) note = "DefiLlama no mide su revenue";
    else if (!revenue) note = "DefiLlama no respondió";
    else if (revenue1yM == null || revenue1yM < MIN_REVENUE_M) note = "Revenue casi nulo";
    if (!note && mcapM == null) note = "Sin market cap";

    const ps = !note && mcapM != null && revenue1yM ? mcapM / revenue1yM : null;
    return {
      ticker,
      sector: meta.sector,
      group: meta.group,
      mcapM,
      fdvM: market?.fdvM ?? null,
      revenue1yM,
      revenueRunM: revenue?.total30dM != null ? (revenue.total30dM * 365) / 30 : null,
      holders1yM: holders?.total1yM ?? null,
      ps,
      vsGroup: null,
      band: null,
      bandLabel: note ? "Sin dato" : "—",
      note,
    };
  });

  const medians = {
    red: median(rows.filter((row) => row.group === "red" && row.ps != null).map((row) => row.ps as number)),
    app: median(rows.filter((row) => row.group === "app" && row.ps != null).map((row) => row.ps as number)),
  };

  for (const row of rows) {
    const reference = medians[row.group];
    if (row.ps == null || reference == null) continue;
    row.vsGroup = row.ps / reference - 1;
    const band = bandOf(row.vsGroup);
    row.band = band.key;
    row.bandLabel = band.label;
  }

  // Los que no tienen múltiplo van al final; el resto, del más barato al más caro.
  rows.sort((a, b) => {
    if (a.vsGroup == null && b.vsGroup == null) return a.ticker.localeCompare(b.ticker);
    if (a.vsGroup == null) return 1;
    if (b.vsGroup == null) return -1;
    return a.vsGroup - b.vsGroup;
  });

  return { generatedAt: new Date().toISOString(), rows, medians, failed };
}
