// Solo servidor. Balances con caché de 12 h y, si la SEC no atiende a este
// servidor (pasa en Vercel), la copia guardada en el repo.

import { unstable_cache } from "next/cache";
import snapshot from "@/lib/data/sec-facts.json";
import {
  cikOf,
  downloadFacts,
  SecBlockedError,
  secJson,
  StockNotFoundError,
  TICKERS_URL,
  type TickerList,
} from "@/lib/sec-facts";
import { FACTS_REVALIDATE_SECONDS } from "@/lib/stocks-config";
import type { CompanyFacts } from "@/lib/stocks-types";

export { StockNotFoundError };

const saved = snapshot.companies as unknown as Record<string, CompanyFacts | undefined>;

/** Después de un rechazo no se insiste por una hora. */
const BLOCK_MS = 60 * 60 * 1000;
let blockedUntil = 0;

const cachedFacts = unstable_cache(downloadFacts, ["sec-company-facts-v4"], {
  revalidate: FACTS_REVALIDATE_SECONDS,
});

async function fetchLive(ticker: string): Promise<CompanyFacts> {
  if (Date.now() < blockedUntil) throw new SecBlockedError("SEC en pausa");
  try {
    const list = await secJson<TickerList>(TICKERS_URL, { next: { revalidate: 24 * 60 * 60 } });
    return await cachedFacts(cikOf(list, ticker));
  } catch (caught) {
    if (caught instanceof SecBlockedError) blockedUntil = Date.now() + BLOCK_MS;
    throw caught;
  }
}

export async function fetchCompanyFacts(ticker: string): Promise<CompanyFacts> {
  try {
    return await fetchLive(ticker);
  } catch (caught) {
    const copy = saved[ticker];
    if (copy && !(caught instanceof StockNotFoundError)) return copy;
    if (caught instanceof SecBlockedError) {
      throw new Error(
        "La SEC no le responde a este servidor, así que por ahora solo se pueden ver las acciones de la lista.",
      );
    }
    throw caught;
  }
}
