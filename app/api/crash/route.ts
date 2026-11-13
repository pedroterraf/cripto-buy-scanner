import { buildCrashPayload, type CrashBundle } from "@/lib/crash";
import { CRASH_SERIES, type CrashSeriesKey } from "@/lib/crash-config";
import { fetchFredSeries } from "@/lib/fred";

/** Las series son diarias a trimestrales: la caché vive en cada fetch (6 h). */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const apiKey = process.env.FRED_API_KEY;
  const keys = Object.keys(CRASH_SERIES) as CrashSeriesKey[];

  const results = await Promise.all(
    keys.map((key) => {
      const { id, start } = CRASH_SERIES[key];
      return apiKey
        ? fetchFredSeries(id, apiKey, start)
        : Promise.resolve({ id, points: [], error: "Falta FRED_API_KEY" });
    }),
  );

  const bundle = {} as CrashBundle;
  keys.forEach((key, index) => {
    bundle[key] = results[index];
  });

  return Response.json(buildCrashPayload(bundle), {
    headers: { "Cache-Control": "no-store" },
  });
}
