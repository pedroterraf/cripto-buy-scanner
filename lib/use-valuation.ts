"use client";

import type { ValuationPayload } from "@/lib/types";
import { useServerData, type ServerDataState } from "@/lib/use-server-data";

export type ValuationState = ServerDataState<ValuationPayload>;

/**
 * Valuación (market cap vs revenue). Vive en el shell: cada escaneo de precios
 * la vuelve a pedir, así el múltiplo sigue al precio.
 */
export function useValuation(): ValuationState {
  return useServerData<ValuationPayload>("/api/valuacion", "valuación");
}
