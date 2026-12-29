import { normalizeTicker } from "@/lib/stocks";
import { buildProfile } from "@/lib/stocks-profile";

export const dynamic = "force-dynamic";

/** Rubro, qué hace, crisis y uso de las ganancias. Solo lo pide la ficha. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticker: string }> },
): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  const ticker = normalizeTicker((await params).ticker);
  if (!ticker) return Response.json({ error: "Ese ticker no es válido." }, { status: 400, headers });
  try {
    return Response.json(await buildProfile(ticker), { headers });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "red";
    return Response.json({ error: message }, { status: 502, headers });
  }
}
