import {
  CandlestickSeries,
  createChart,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
} from "lightweight-charts";
import { PLAN_COLORS, SMA_FAST, SMA_SLOW } from "@/lib/constants";
import { smaLine } from "@/lib/sma";
import type { Candle } from "@/lib/types";

export interface StockLevels {
  ath: number;
  intrinsicValue: number | null;
}

export interface StockChartHandle {
  chart: IChartApi;
  applyPrice: (price: number) => void;
}

export function drawStockChart(
  host: HTMLElement,
  candles: Candle[],
  levels: StockLevels,
): StockChartHandle {
  host.replaceChildren();
  const chart = createChart(host, {
    autoSize: true,
    layout: {
      background: { color: "#0b0d14" },
      textColor: "#8d8678",
      fontFamily: "IBM Plex Mono, ui-monospace, monospace",
    },
    grid: { vertLines: { color: "#2c3140" }, horzLines: { color: "#2c3140" } },
    rightPriceScale: { borderColor: "#2c3140", mode: PriceScaleMode.Logarithmic },
    timeScale: { borderColor: "#2c3140", rightOffset: 6 },
    crosshair: { vertLine: { color: "#5c584f" }, horzLine: { color: "#5c584f" } },
  });
  const series = chart.addSeries(CandlestickSeries, {
    upColor: PLAN_COLORS.buy,
    downColor: PLAN_COLORS.inv,
    wickUpColor: PLAN_COLORS.buy,
    wickDownColor: PLAN_COLORS.inv,
    borderVisible: false,
    priceFormat: { type: "price", precision: 2, minMove: 0.01 },
  });
  series.setData(candles);
  series.createPriceLine({
    price: levels.ath,
    color: PLAN_COLORS.tp2,
    lineWidth: 1,
    lineStyle: LineStyle.Dotted,
    axisLabelVisible: true,
    title: "MÁX",
  });
  if (levels.intrinsicValue != null) {
    series.createPriceLine({
      price: levels.intrinsicValue,
      color: PLAN_COLORS.tp1,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "VALOR",
    });
  }
  for (const [period, color] of [
    [SMA_FAST, PLAN_COLORS.sma50],
    [SMA_SLOW, PLAN_COLORS.sma200],
  ] as const) {
    const points = smaLine(candles, period);
    if (!points.length) continue;
    chart
      .addSeries(LineSeries, {
        color,
        lineWidth: 2,
        priceLineVisible: false,
        title: "SMA " + period,
      })
      .setData(points);
  }
  // Los últimos ~5 años en semanal, ~1 en diario; el resto queda hacia atrás.
  chart.timeScale().setVisibleLogicalRange({ from: candles.length - 260, to: candles.length + 6 });

  return {
    chart,
    applyPrice(price) {
      const last = candles.at(-1);
      if (!last) return;
      series.update({
        ...last,
        close: price,
        high: Math.max(last.high, price),
        low: Math.min(last.low, price),
      });
    },
  };
}
