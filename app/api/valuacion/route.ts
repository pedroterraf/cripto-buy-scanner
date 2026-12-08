import { buildValuation } from "@/lib/valuation";

/** Market cap con 1 min de caché y revenue con 6 h: la frescura la deciden los fetch. */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const payload = await buildValuation();
  return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
}
