import { StockNotFoundError } from "@/lib/sec";
import { buildStock, normalizeTicker } from "@/lib/stocks";

/** Precio con 1 min de caché, historia 1 h y balances 12 h. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticker: string }> },
): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  const ticker = normalizeTicker((await params).ticker);
  if (!ticker) return Response.json({ error: "Ese ticker no es válido." }, { status: 400, headers });
  try {
    return Response.json(await buildStock(ticker), { headers });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "red";
    const status = caught instanceof StockNotFoundError ? 404 : 502;
    return Response.json({ error: message }, { status, headers });
  }
}
