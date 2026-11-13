import {
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type LineData,
  type SeriesMarker,
  type SeriesType,
  type Time,
} from "lightweight-charts";
import type { SeriesPoint } from "@/lib/types";

export interface ChartMarker {
  date: string;
  text: string;
  color: string;
}

export interface DualLine {
  points: SeriesPoint[];
  color: string;
  title: string;
  precision: number;
  /** "histogram" dibuja barras: `upColor` para positivos, `downColor` para negativos. */
  kind?: "line" | "histogram";
  upColor?: string;
  downColor?: string;
  /** Escala logarítmica (solo para precios). */
  log?: boolean;
  /** Eje invertido: cuando la línea baja, el valor sube. */
  invert?: boolean;
  /** Desde esta fecha la línea se dibuja punteada en `projectedColor`. */
  projectedFrom?: string;
  projectedColor?: string;
  /** Etiquetas sobre puntos de la serie (la fecha tiene que existir en `points`). */
  markers?: ChartMarker[];
}

/** Franja vertical de fondo entre dos fechas (crashes, proyección). */
export interface ChartBand {
  from: string;
  to: string;
  color: string;
}

export interface DualChartHandle {
  chart: IChartApi;
}

function toLine(points: SeriesPoint[]): LineData<Time>[] {
  return points.map((point) => ({ time: point.date as Time, value: point.value }));
}

function attachMarkers(
  series: ISeriesApi<SeriesType>,
  points: SeriesPoint[],
  markers: ChartMarker[] | undefined,
): void {
  if (!markers?.length) return;
  const dates = new Set(points.map((point) => point.date));
  const list: SeriesMarker<Time>[] = markers
    .filter((marker) => dates.has(marker.date))
    .map((marker) => ({
      time: marker.date as Time,
      position: "aboveBar",
      shape: "arrowDown",
      color: marker.color,
      text: marker.text,
    }));
  if (list.length) createSeriesMarkers(series, list);
}

function addSeries(
  chart: IChartApi,
  scale: "left" | "right",
  line: DualLine,
  compact: boolean,
): void {
  const priceFormat = {
    type: "price" as const,
    precision: line.precision,
    minMove: 1 / 10 ** line.precision,
  };
  const title = compact ? "" : line.title;

  if (line.kind === "histogram") {
    const series = chart.addSeries(HistogramSeries, {
      priceScaleId: scale,
      priceLineVisible: false,
      lastValueVisible: true,
      title,
      priceFormat,
      base: 0,
    });
    const data: HistogramData<Time>[] = line.points.map((point) => ({
      time: point.date as Time,
      value: point.value,
      color: point.value >= 0 ? line.upColor ?? line.color : line.downColor ?? line.color,
    }));
    series.setData(data);
    attachMarkers(series, line.points, line.markers);
    return;
  }

  const options = {
    priceScaleId: scale,
    lineWidth: 2 as const,
    priceLineVisible: false,
    lastValueVisible: true,
    priceFormat,
  };

  if (!line.projectedFrom) {
    const series = chart.addSeries(LineSeries, { ...options, color: line.color, title });
    series.setData(toLine(line.points));
    attachMarkers(series, line.points, line.markers);
    return;
  }

  // Dos tramos que comparten el punto de corte para que la línea no se corte.
  const past = line.points.filter((point) => point.date <= line.projectedFrom!);
  const future = line.points.filter((point) => point.date > line.projectedFrom!);
  if (past.length && future.length) future.unshift(past[past.length - 1]);

  const pastSeries = chart.addSeries(LineSeries, {
    ...options,
    color: line.color,
    title,
    lastValueVisible: !future.length,
  });
  pastSeries.setData(toLine(past));
  const lastPast = past[past.length - 1]?.date;
  attachMarkers(pastSeries, past, line.markers?.filter((marker) => marker.date <= (lastPast ?? "")));

  if (future.length) {
    const futureSeries = chart.addSeries(LineSeries, {
      ...options,
      color: line.projectedColor ?? line.color,
      lineStyle: LineStyle.Dashed,
      lineWidth: 3,
      title: "",
    });
    futureSeries.setData(toLine(future));
    attachMarkers(
      futureSeries,
      future,
      line.markers?.filter((marker) => marker.date > (lastPast ?? "")),
    );
  }
}

/**
 * Franjas como histograma en una escala propia e invisible, con barras en cada
 * fecha que ya tienen las series (así quedan macizas y no estiran el eje).
 */
function addBands(chart: IChartApi, bands: ChartBand[], left: DualLine, right: DualLine): void {
  if (!bands.length) return;
  const dates = Array.from(
    new Set([...left.points, ...right.points].map((point) => point.date)),
  ).sort();
  const data: HistogramData<Time>[] = [];
  for (const date of dates) {
    const band = bands.find((item) => date >= item.from && date <= item.to);
    data.push(
      band
        ? { time: date as Time, value: 1, color: band.color }
        : { time: date as Time, value: 0, color: "rgba(0, 0, 0, 0)" },
    );
  }
  if (!data.some((point) => point.value)) return;
  const series = chart.addSeries(HistogramSeries, {
    priceScaleId: "bands",
    priceLineVisible: false,
    lastValueVisible: false,
    base: 0,
  });
  chart.priceScale("bands").applyOptions({
    visible: false,
    scaleMargins: { top: 0, bottom: 0 },
  });
  series.setData(data);
}

/** Dos series con ejes propios: `left` a la izquierda, `right` a la derecha. */
export function drawDualChart(
  host: HTMLElement,
  left: DualLine,
  right: DualLine,
  compact: boolean,
  bands: ChartBand[] = [],
): DualChartHandle {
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
    leftPriceScale: {
      visible: true,
      borderColor: "#2c3140",
      mode: left.log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
      invertScale: Boolean(left.invert),
      scaleMargins: { top: 0.1, bottom: 0.08 },
    },
    rightPriceScale: {
      visible: true,
      borderColor: "#2c3140",
      mode: right.log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
      invertScale: Boolean(right.invert),
      scaleMargins: { top: 0.1, bottom: 0.08 },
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

  addBands(chart, bands, left, right);
  addSeries(chart, "left", left, compact);
  addSeries(chart, "right", right, compact);
  chart.timeScale().fitContent();
  return { chart };
}
