import {
  createChart,
  HistogramSeries,
  type HistogramData,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { LIQUIDITY_COLORS } from "@/lib/liquidity-config";
import type { TreasuryWeek } from "@/lib/types";

export interface TreasuryChartHandle {
  chart: IChartApi;
}

/** Las semanas previstas van en el mismo color pero translúcidas. */
function colorOf(week: TreasuryWeek): string {
  const base = week.net >= 0 ? LIQUIDITY_COLORS.up : LIQUIDITY_COLORS.down;
  return week.forecast ? base + "66" : base;
}

/**
 * Barras semanales del Tesoro: arriba (verde) devuelve dólares, abajo (rojo)
 * los saca. En miles de millones de USD.
 */
export function drawTreasuryChart(
  host: HTMLElement,
  weeks: TreasuryWeek[],
  compact: boolean,
): TreasuryChartHandle {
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
      vertLines: { visible: false },
      horzLines: { color: "#2c3140" },
    },
    rightPriceScale: {
      borderColor: "#2c3140",
      scaleMargins: { top: 0.1, bottom: 0.1 },
    },
    timeScale: {
      borderColor: "#2c3140",
      rightOffset: 1,
      fixLeftEdge: true,
      fixRightEdge: true,
    },
    crosshair: {
      vertLine: { color: "#5c584f" },
      horzLine: { color: "#5c584f" },
    },
    handleScale: { axisPressedMouseMove: false },
  });

  const bars = chart.addSeries(HistogramSeries, {
    base: 0,
    priceLineVisible: false,
    lastValueVisible: false,
    priceFormat: { type: "price", precision: 0, minMove: 1 },
  });
  const data: HistogramData<Time>[] = weeks.map((week) => ({
    time: week.week as Time,
    value: week.net,
    color: colorOf(week),
  }));
  bars.setData(data);
  bars.createPriceLine({
    price: 0,
    color: "#5c584f",
    lineWidth: 1,
    lineStyle: 0,
    axisLabelVisible: false,
  });

  chart.timeScale().fitContent();
  return { chart };
}
