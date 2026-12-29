// Solo servidor. Balances de una empresa, de la fuente más al día que responda:
// 1. la SEC en vivo; 2. la copia guardada de la SEC más el trimestre nuevo de
// Yahoo (en Vercel la SEC rechaza los pedidos); 3. solo Yahoo.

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
import { downloadYahooFacts, withLatestQuarter } from "@/lib/yahoo-facts";

export { StockNotFoundError };

const saved = snapshot.companies as unknown as Record<string, CompanyFacts | undefined>;

/** Después de un rechazo no se insiste por una hora. */
const BLOCK_MS = 60 * 60 * 1000;
let blockedUntil = 0;

/** Ninguna empresa presenta antes de esto: un trimestre más dos semanas. */
const NEXT_REPORT_MS = 105 * 86_400_000;

const cachedFacts = unstable_cache(downloadFacts, ["sec-company-facts-v7"], {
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
  } catch {
    const copy = saved[ticker];
    if (!copy) return downloadYahooFacts(ticker);
    if (Date.now() < Date.parse(copy.asOf) + NEXT_REPORT_MS) return copy;
    try {
      return withLatestQuarter(copy, await downloadYahooFacts(ticker));
    } catch {
      return copy;
    }
  }
}
