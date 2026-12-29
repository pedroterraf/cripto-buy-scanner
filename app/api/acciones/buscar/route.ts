import { searchStocks } from "@/lib/yahoo-facts";

export const dynamic = "force-dynamic";

/** /api/acciones/buscar?q=apple → acciones de EE.UU. que coinciden. */
export async function GET(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 40);
  if (!query) return Response.json([], { headers });
  try {
    return Response.json(await searchStocks(query), { headers });
  } catch (caught) {
    const error = caught instanceof Error ? caught.message : "red";
    return Response.json({ error }, { status: 502, headers });
  }
}
