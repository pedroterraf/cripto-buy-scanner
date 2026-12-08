"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchKlines } from "@/lib/binance";
import { WEEKLY_KLINE_LIMIT } from "@/lib/constants";
import { buildCycleModel, type CycleModel } from "@/lib/cycle";
import type { CycleOverlay } from "@/lib/cycle-bands";
import { MEMPOOL_TIP_HEIGHT_URL } from "@/lib/cycle-config";
import type { Candle, CycleHistoryPayload } from "@/lib/types";

/** Las velas semanales no cambian de un minuto a otro: no pedir más seguido. */
const MIN_RELOAD_MS = 60_000;

export interface CycleState {
  model: CycleModel | null;
  /** Fases y halvings listos para dibujar en cualquier gráfico. */
  overlay: CycleOverlay | null;
  btcWeekly: Candle[] | null;
  /** Ciclos medidos, MVRV y miedo y codicia (servidor). null si no respondió. */
  history: CycleHistoryPayload | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

async function fetchTipHeight(): Promise<number | null> {
  try {
    const response = await fetch(MEMPOOL_TIP_HEIGHT_URL);
    if (!response.ok) return null;
    const height = Number(await response.text());
    return Number.isFinite(height) ? height : null;
  } catch {
    return null;
  }
}

async function fetchHistory(): Promise<CycleHistoryPayload | null> {
  try {
    const response = await fetch("/api/ciclo");
    if (!response.ok) return null;
    return (await response.json()) as CycleHistoryPayload;
  } catch {
    return null;
  }
}

/**
 * Ciclo de halving de BTC. Corre en el navegador porque Binance se lee desde el
 * cliente (desde los servidores de EE.UU. responde 451). Vive en el shell: cada
 * escaneo lo refresca.
 */
export function useCycle(): CycleState {
  const [btcWeekly, setBtcWeekly] = useState<Candle[] | null>(null);
  const [tipHeight, setTipHeight] = useState<number | null>(null);
  const [history, setHistory] = useState<CycleHistoryPayload | null>(null);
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
        const [candles, height, measured] = await Promise.all([
          fetchKlines("BTCUSDT", "1w", WEEKLY_KLINE_LIMIT),
          fetchTipHeight(),
          fetchHistory(),
        ]);
        setBtcWeekly(candles);
        if (height != null) setTipHeight(height);
        if (measured) setHistory(measured);
        lastOkRef.current = Date.now();
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "red";
        setError("No pude leer BTC en Binance (" + message + ").");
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
  }, [reload]);

  const model = useMemo(
    () => (btcWeekly ? buildCycleModel(btcWeekly, tipHeight, history) : null),
    [btcWeekly, tipHeight, history],
  );
  const overlay = useMemo<CycleOverlay | null>(
    () => (model ? { bands: model.bands, halvings: model.halvings } : null),
    [model],
  );

  return { model, overlay, btcWeekly, history, loading, error, reload };
}
