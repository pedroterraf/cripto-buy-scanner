import { buildCycleHistory } from "@/lib/cycle-history";

/** Coin Metrics con 6 h de caché y el índice de miedo con 1 h: la frescura la deciden los fetch. */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const payload = await buildCycleHistory();
  return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
}
