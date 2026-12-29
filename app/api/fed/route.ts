import { buildFedPayload, type FedBundle } from "@/lib/fed";
import { FED_SERIES, type FedSeriesKey } from "@/lib/fed-config";
import { fetchFredSeries } from "@/lib/fred";

/** La caché vive en cada fetch (6 h). */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const apiKey = process.env.FRED_API_KEY;
  const keys = Object.keys(FED_SERIES) as FedSeriesKey[];
  const results = await Promise.all(
    keys.map((key) => {
      const { id, start } = FED_SERIES[key];
      return apiKey
        ? fetchFredSeries(id, apiKey, start)
        : Promise.resolve({ id, points: [], error: "Falta FRED_API_KEY" });
    }),
  );
  const bundle = Object.fromEntries(keys.map((key, index) => [key, results[index]])) as FedBundle;
  return Response.json(buildFedPayload(bundle), { headers: { "Cache-Control": "no-store" } });
}
