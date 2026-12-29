"use client";

import { useEffect, useRef, useState } from "react";
import { drawStockChart, type StockChartHandle } from "@/lib/draw-stock-chart";
import { formatPrice } from "@/lib/format";
import { crossEvents, smaLine } from "@/lib/sma";
import { SMA_FAST, SMA_SLOW } from "@/lib/constants";
import type { StockCandles, StockRow } from "@/lib/stocks-types";
import type { Candle, ChartTimeframe } from "@/lib/types";

function trend(candles: Candle[] | undefined): { label: string; tone: string } {
  if (!candles) return { label: "…", tone: "" };
  const { regime } = crossEvents(smaLine(candles, SMA_FAST), smaLine(candles, SMA_SLOW));
  if (regime === "golden") return { label: "Cruce dorado", tone: " golden" };
  if (regime === "death") return { label: "Cruce de la muerte", tone: " death" };
  return { label: "Sin SMA 200", tone: "" };
}

interface StockChartProps {
  /** Una acción, o el ETF de un índice. */
  row: Pick<StockRow, "ticker" | "price" | "ath" | "intrinsicValue">;
  /** En el celular va dentro de una hoja: muestra Cerrar. */
  onClose?: () => void;
}

export function StockChart({ row, onClose }: StockChartProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<StockChartHandle | null>(null);
  const [timeframe, setTimeframe] = useState<ChartTimeframe>("weekly");
  const [loaded, setLoaded] = useState<{ ticker: string; data: StockCandles } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { ticker, price, ath, intrinsicValue } = row;
  const data = loaded?.ticker === ticker ? loaded.data : null;

  useEffect(() => {
    const abort = new AbortController();
    setError(null);
    (async () => {
      try {
        const response = await fetch("/api/acciones/" + ticker + "/velas", { signal: abort.signal });
        const body = (await response.json()) as StockCandles & { error?: string };
        if (!response.ok) throw new Error(body.error ?? "API " + response.status);
        setLoaded({ ticker, data: body });
      } catch (caught) {
        if (abort.signal.aborted) return;
        setError("No pude leer las velas (" + (caught instanceof Error ? caught.message : "red") + ").");
      }
    })();
    return () => abort.abort();
  }, [ticker]);

  // El precio va aparte para no redibujar (y perder el zoom) en cada refresco.
  const priceRef = useRef(price);
  const valueRef = useRef(intrinsicValue);
  useEffect(() => {
    priceRef.current = price;
    valueRef.current = intrinsicValue;
    handleRef.current?.applyPrice(price);
  }, [price, intrinsicValue]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !data?.[timeframe].length) return;
    const handle = drawStockChart(host, data[timeframe], { ath, intrinsicValue: valueRef.current });
    handle.applyPrice(priceRef.current);
    handleRef.current = handle;
    return () => {
      handleRef.current = null;
      handle.chart.remove();
    };
  }, [data, timeframe, ath]);

  const daily = trend(data?.daily);
  const weekly = trend(data?.weekly);

  return (
    <div className="chart-pane" data-testid="stock-chart">
      <div className="sheet-chrome" {...(onClose ? { "data-sheet-chrome": "" } : {})}>
        {onClose ? <div className="grab" aria-hidden="true" /> : null}
        <div className="sheet-head">
          <div>
            <h2 id="sheetTitle">
              {ticker} · {timeframe === "weekly" ? "1W" : "1D"}
            </h2>
            <p className="sheet-meta">
              US$ {formatPrice(price, 2)} · máximo {formatPrice(ath, 2)}
              {intrinsicValue != null ? " · valor estimado " + formatPrice(intrinsicValue, 2) : ""}
            </p>
          </div>
          {onClose ? (
            <button className="close" type="button" onClick={onClose}>
              Cerrar
            </button>
          ) : null}
          <div className="tf-switch" role="group" aria-label="Período de las velas">
            {(["weekly", "daily"] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={timeframe === item}
                onClick={() => setTimeframe(item)}
              >
                {item === "weekly" ? "Semanal" : "Diario"}
              </button>
            ))}
          </div>
        </div>
        <div className="ta-bar">
          <div className={"ta-chip" + daily.tone}>
            <b>Tendencia diaria</b>
            {daily.label}
          </div>
          <div className={"ta-chip" + weekly.tone}>
            <b>Tendencia semanal</b>
            {weekly.label}
          </div>
        </div>
      </div>
      <div className="chart-stage">
        {error ? <p className="chart-error">{error}</p> : null}
        {!data && !error ? <p className="chart-loading">Cargando velas…</p> : null}
        <div className="chart-host" ref={hostRef} />
      </div>
    </div>
  );
}
