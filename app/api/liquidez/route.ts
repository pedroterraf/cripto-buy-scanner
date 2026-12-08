import { fetchFredBundle, fetchStablecoinSupply, type FredBundle } from "@/lib/fred";
import {
  buildMetrics,
  buildNetLiquidity,
  evaluateRegime,
  fundingStressSeries,
  trimForChart,
} from "@/lib/liquidity";
import { FRED_SERIES, type FredKey } from "@/lib/liquidity-config";
import { fetchTreasuryFlow } from "@/lib/treasury";
import type { LiquidityPayload } from "@/lib/types";

/** Los datos de FRED son semanales: la caché vive en cada fetch (6 h). */
export const dynamic = "force-dynamic";

function emptyBundle(error: string): FredBundle {
  const keys = Object.keys(FRED_SERIES) as FredKey[];
  const bundle = {} as FredBundle;
  for (const key of keys) {
    bundle[key] = { id: FRED_SERIES[key].id, points: [], error };
  }
  return bundle;
}

export async function GET(): Promise<Response> {
  const apiKey = process.env.FRED_API_KEY;

  const [bundle, stablecoins, treasury] = await Promise.all([
    apiKey
      ? fetchFredBundle(apiKey)
      : Promise.resolve(emptyBundle("Falta FRED_API_KEY")),
    fetchStablecoinSupply(),
    fetchTreasuryFlow(),
  ]);

  const net = buildNetLiquidity(bundle.walcl, bundle.tga, bundle.rrp);
  const metrics = buildMetrics(bundle, stablecoins, net);
  const regime = evaluateRegime(
    net.points,
    bundle.walcl.points,
    bundle.m2.points,
    bundle.hySpread.points,
    fundingStressSeries(bundle.sofr, bundle.iorb),
  );

  const failed = Object.values(bundle)
    .filter((series) => series.error)
    .map((series) => series.id);
  if (stablecoins.error) failed.push(stablecoins.id);

  const payload: LiquidityPayload = {
    generatedAt: new Date().toISOString(),
    regime,
    metrics,
    netLiquidity: trimForChart(net.points),
    netLiquidityError: net.error,
    treasury,
    failed,
  };

  // Sin caché de navegador: el cliente pregunta siempre y la frescura la decide
  // la caché de los fetch a FRED (6 h), no el browser.
  return Response.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
