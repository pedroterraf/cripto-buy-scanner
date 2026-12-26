import { normalizeTicker } from "@/lib/stocks";
import type { StockCandles } from "@/lib/stocks-types";
import { fetchDaily, fetchWeekly } from "@/lib/yahoo";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticker: string }> },
): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  const ticker = normalizeTicker((await params).ticker);
  if (!ticker) return Response.json({ error: "Ese ticker no es válido." }, { status: 400, headers });
  try {
    const [weekly, daily] = await Promise.all([fetchWeekly(ticker), fetchDaily(ticker)]);
    const body: StockCandles = { weekly: weekly.candles, daily };
    return Response.json(body, { headers });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "red";
    return Response.json({ error: message }, { status: 502, headers });
  }
}
