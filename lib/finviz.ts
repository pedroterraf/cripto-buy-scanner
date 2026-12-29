// Solo servidor. Finviz en vivo con caché de un día; si no responde, la copia.

import snapshot from "@/lib/data/finviz.json";
import { downloadDescription, downloadFinviz, type FinvizFacts } from "@/lib/finviz-parse";

const saved = snapshot.companies as Record<string, FinvizFacts | undefined>;

/** Después de un rechazo no se insiste por una hora. */
const BLOCK_MS = 60 * 60 * 1000;
let blockedUntil = 0;

/** Misma página y misma caché que los números. */
const request = () => ({ next: { revalidate: 24 * 60 * 60 }, signal: AbortSignal.timeout(10_000) });

export async function fetchDescription(ticker: string): Promise<string | null> {
  return Date.now() < blockedUntil ? null : downloadDescription(ticker, request());
}

export async function fetchFinviz(ticker: string): Promise<FinvizFacts> {
  // Sin este dato el criterio queda "sin dato"; el resto se puede medir igual.
  const copy = saved[ticker] ?? { institutional: null, debtToEquity: null };
  if (Date.now() < blockedUntil) return copy;
  try {
    const live = await downloadFinviz(ticker, request());
    return {
      ...live,
      institutional: live.institutional ?? copy.institutional,
      debtToEquity: live.debtToEquity ?? copy.debtToEquity,
    };
  } catch (caught) {
    if (caught instanceof Error && /403|429/.test(caught.message)) blockedUntil = Date.now() + BLOCK_MS;
    return copy;
  }
}
