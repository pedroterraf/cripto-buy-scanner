import {
  createChart,
  LineSeries,
  PriceScaleMode,
  type IChartApi,
  type LineData,
  type Time,
} from "lightweight-charts";
import { LIQUIDITY_COLORS } from "@/lib/liquidity-config";
import type { SeriesPoint } from "@/lib/types";

export interface LiquidityChartHandle {
  chart: IChartApi;
}

function toLine(points: SeriesPoint[]): LineData<Time>[] {
  return points.map((point) => ({ time: point.date as Time, value: point.value }));
}

/**
 * Liquidez neta contra un activo semanal, doble eje: liquidez a la derecha en miles de
 * millones, el activo a la izquierda en escala logarítmica.
 */
export function drawLiquidityChart(
  host: HTMLElement,
  net: SeriesPoint[],
  asset: SeriesPoint[],
  assetLabel: string,
  compact: boolean,
): LiquidityChartHandle {
  host.replaceChildren();
  const chart = createChart(host, {
    autoSize: true,
    layout: {
      background: { color: "#0b0d14" },
      textColor: "#8d8678",
      fontFamily: "IBM Plex Mono, ui-monospace, monospace",
      fontSize: compact ? 9 : 11,
    },
    grid: {
      vertLines: { color: "#2c3140" },
      horzLines: { color: "#2c3140" },
    },
    rightPriceScale: {
      visible: true,
      borderColor: "#2c3140",
      scaleMargins: { top: 0.08, bottom: 0.08 },
    },
    leftPriceScale: {
      visible: true,
      borderColor: "#2c3140",
      mode: PriceScaleMode.Logarithmic,
      scaleMargins: { top: 0.08, bottom: 0.08 },
    },
    timeScale: {
      borderColor: "#2c3140",
      rightOffset: 2,
      fixLeftEdge: true,
      fixRightEdge: true,
    },
    crosshair: {
      vertLine: { color: "#5c584f" },
      horzLine: { color: "#5c584f" },
    },
    handleScale: { axisPressedMouseMove: false },
  });

  const assetSeries = chart.addSeries(LineSeries, {
    priceScaleId: "left",
    color: LIQUIDITY_COLORS.btc,
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: true,
    title: compact ? "" : assetLabel,
    priceFormat: { type: "price", precision: 0, minMove: 1 },
  });
  assetSeries.setData(toLine(asset));

  const netSeries = chart.addSeries(LineSeries, {
    priceScaleId: "right",
    color: LIQUIDITY_COLORS.net,
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: true,
    title: compact ? "" : "Liquidez neta",
    priceFormat: { type: "price", precision: 0, minMove: 1 },
  });
  netSeries.setData(toLine(net));

  chart.timeScale().fitContent();

  return { chart };
}
