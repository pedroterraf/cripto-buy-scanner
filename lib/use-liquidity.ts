"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiquidityPayload } from "@/lib/types";

/**
 * Los datos de FRED son semanales y el servidor los cachea 6 h: volver a pedir
 * antes de este rato no puede traer nada nuevo. Corta las ráfagas de montaje y
 * deja que el botón Escanear llame sin pensarlo.
 */
const MIN_RELOAD_MS = 60_000;

export interface LiquidityState {
  data: LiquidityPayload | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Estado de la pestaña Liquidez. Vive en el shell de la app para que cada
 * escaneo de precios refresque también M2, el balance de la Fed y el resto.
 */
export function useLiquidity(): LiquidityState {
  const [data, setData] = useState<LiquidityPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastOkRef = useRef(0);

  const reload = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;
    if (lastOkRef.current && Date.now() - lastOkRef.current < MIN_RELOAD_MS) return;

    setLoading(true);
    setError(null);
    const request = (async () => {
      try {
        const response = await fetch("/api/liquidez");
        if (!response.ok) throw new Error("API " + response.status);
        setData((await response.json()) as LiquidityPayload);
        lastOkRef.current = Date.now();
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "red";
        setError("No pude leer los datos de liquidez (" + message + ").");
      } finally {
        inFlightRef.current = null;
        setLoading(false);
      }
    })();
    inFlightRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    void reload();
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  return { data, loading, error, reload };
}
