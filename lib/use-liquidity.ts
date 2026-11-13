"use client";

import type { LiquidityPayload } from "@/lib/types";
import { useServerData, type ServerDataState } from "@/lib/use-server-data";

export type LiquidityState = ServerDataState<LiquidityPayload>;

/**
 * Estado de la pestaña Liquidez. Vive en el shell de la app para que cada
 * escaneo de precios refresque también M2, el balance de la Fed y el resto.
 */
export function useLiquidity(): LiquidityState {
  return useServerData<LiquidityPayload>("/api/liquidez", "liquidez");
}
