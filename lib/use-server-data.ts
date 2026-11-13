"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Los datos de FRED los cachea el servidor 6 h: volver a pedir antes de este
 * rato no puede traer nada nuevo. Corta las ráfagas de montaje y deja que el
 * botón Escanear llame sin pensarlo.
 */
const MIN_RELOAD_MS = 60_000;

export interface ServerDataState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Lee un JSON de una ruta propia (/api/...). Vive en el shell de la app para
 * que cada escaneo de precios refresque también estas pestañas. También
 * recarga al volver a la pestaña del navegador.
 */
export function useServerData<T>(url: string, what: string): ServerDataState<T> {
  const [data, setData] = useState<T | null>(null);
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
        const response = await fetch(url);
        if (!response.ok) throw new Error("API " + response.status);
        setData((await response.json()) as T);
        lastOkRef.current = Date.now();
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "red";
        setError("No pude leer los datos de " + what + " (" + message + ").");
      } finally {
        inFlightRef.current = null;
        setLoading(false);
      }
    })();
    inFlightRef.current = request;
    return request;
  }, [url, what]);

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
