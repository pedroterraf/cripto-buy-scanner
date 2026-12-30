import { fetchFredSeries } from "@/lib/fred";
import { buildMacroPayload, type MacroBundle } from "@/lib/macro";
import { MACRO_SERIES, type MacroSeriesKey } from "@/lib/macro-config";
import { fetchQuote, fetchWeekly } from "@/lib/yahoo";

/** La caché vive en cada fetch: FRED 6 h, precio 1 min. */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const apiKey = process.env.FRED_API_KEY;
  const keys = Object.keys(MACRO_SERIES) as MacroSeriesKey[];
  try {
    const [quote, weekly, results] = await Promise.all([
      fetchQuote("^GSPC"),
      fetchWeekly("^GSPC"),
      Promise.all(
        keys.map((key) => {
          const { id, start } = MACRO_SERIES[key];
          return apiKey
            ? fetchFredSeries(id, apiKey, start)
            : Promise.resolve({ id, points: [], error: "Falta FRED_API_KEY" });
        }),
      ),
    ]);
    const bundle = Object.fromEntries(keys.map((key, index) => [key, results[index]])) as MacroBundle;
    return Response.json(buildMacroPayload(bundle, weekly.candles, quote.price), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (caught) {
    const error = caught instanceof Error ? caught.message : "red";
    return Response.json({ error: "No pude leer el S&P 500: " + error }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
