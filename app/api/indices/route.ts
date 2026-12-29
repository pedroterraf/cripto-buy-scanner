import { readIndices } from "@/lib/indices";

/** La caché vive en cada fetch: precio 1 min, historia 1 h. */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const payload = await readIndices();
  return Response.json(payload, {
    status: payload.rows.length ? 200 : 502,
    headers: { "Cache-Control": "no-store" },
  });
}
