// Solo servidor. Precio e historia de acciones (Yahoo Finance, sin key).

import { StockNotFoundError } from "@/lib/sec";
import { HISTORY_REVALIDATE_SECONDS, QUOTE_REVALIDATE_SECONDS } from "@/lib/stocks-config";
import type { Candle } from "@/lib/types";

const CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart/";

interface YahooChart {
  meta: {
    regularMarketPrice: number;
    regularMarketTime: number;
    regularMarketDayHigh?: number;
    chartPreviousClose?: number;
  };
  timestamp?: number[];
  events?: {
    splits?: Record<string, { date: number; numerator: number; denominator: number }>;
    dividends?: Record<string, { date: number; amount: number }>;
  };
  indicators: { quote: Array<Record<"open" | "high" | "low" | "close", Array<number | null>>> };
}

export interface Split {
  date: string;
  ratio: number;
}

/** Por acción, ajustado por splits, en la moneda en que cotiza. */
export interface Dividend {
  date: string;
  amount: number;
}

export interface Quote {
  price: number;
  at: string;
  dayHigh: number;
  changePct: number | null;
}

async function fetchChart(ticker: string, query: string, revalidate: number): Promise<YahooChart> {
  const response = await fetch(CHART_URL + encodeURIComponent(ticker) + "?" + query, {
    next: { revalidate },
  });
  if (response.status === 404) throw new StockNotFoundError("Yahoo no tiene precio de " + ticker + ".");
  if (!response.ok) throw new Error("Yahoo " + response.status);
  const body = (await response.json()) as { chart: { result: YahooChart[] | null } };
  const result = body.chart.result?.[0];
  if (!result) throw new Error("Yahoo: respuesta vacía");
  return result;
}

function day(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

function toCandles(chart: YahooChart): Candle[] {
  const quote = chart.indicators.quote[0];
  const byDay = new Map<string, Candle>();
  (chart.timestamp ?? []).forEach((seconds, index) => {
    const open = quote.open?.[index];
    const high = quote.high?.[index];
    const low = quote.low?.[index];
    const close = quote.close?.[index];
    if (open == null || high == null || low == null || close == null) return;
    const time = day(seconds);
    byDay.set(time, { time, open, high, low, close });
  });
  return [...byDay.values()].sort((a, b) => a.time.localeCompare(b.time));
}

export async function fetchQuote(ticker: string): Promise<Quote> {
  const { meta } = await fetchChart(ticker, "range=1d&interval=1d", QUOTE_REVALIDATE_SECONDS);
  const price = meta.regularMarketPrice;
  if (!Number.isFinite(price) || price <= 0) throw new Error("Yahoo: sin precio");
  return {
    price,
    at: new Date(meta.regularMarketTime * 1000).toISOString(),
    dayHigh: Math.max(price, meta.regularMarketDayHigh ?? price),
    changePct: meta.chartPreviousClose ? (price / meta.chartPreviousClose - 1) * 100 : null,
  };
}

/** Todo el historial semanal, ajustado por splits, con sus splits y dividendos. */
export async function fetchWeekly(
  ticker: string,
): Promise<{ candles: Candle[]; splits: Split[]; dividends: Dividend[] }> {
  // period2 fijo por hora: la URL es la clave de la caché.
  const hour = Math.ceil(Date.now() / 3_600_000) * 3600;
  const chart = await fetchChart(
    ticker,
    "period1=0&period2=" + hour + "&interval=1wk&events=div%7Csplit",
    HISTORY_REVALIDATE_SECONDS,
  );
  return {
    candles: toCandles(chart),
    splits: Object.values(chart.events?.splits ?? {}).map((split) => ({
      date: day(split.date),
      ratio: split.numerator / split.denominator,
    })),
    dividends: Object.values(chart.events?.dividends ?? {})
      .filter((item) => item.amount > 0)
      .map((item) => ({ date: day(item.date), amount: item.amount }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export async function fetchDaily(ticker: string): Promise<Candle[]> {
  return toCandles(await fetchChart(ticker, "range=5y&interval=1d", HISTORY_REVALIDATE_SECONDS));
}
