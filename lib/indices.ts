// Solo servidor. Dónde está cada índice y qué pasó antes en situaciones parecidas.

import { INDEX_RULES, INDICES, type IndexConfig } from "@/lib/indices-config";
import type { IndexRow, IndexSituation, IndicesPayload, OutcomeStats } from "@/lib/indices-types";
import type { Candle } from "@/lib/types";
import { fetchQuote, fetchWeekly } from "@/lib/yahoo";

interface Week {
  date: string;
  close: number;
  drawdown: number;
  averageGap: number;
  situation: IndexSituation;
  /** Variación de los 12 meses siguientes; null si todavía no pasaron. */
  next: number | null;
}

/** Cada semana con lo que se sabía en ese momento, sin mirar hacia adelante. */
function readWeeks(candles: Candle[]): Week[] {
  const { averageWeeks, yearWeeks, bigDrop } = INDEX_RULES;
  const out: Week[] = [];
  let max = 0;
  let sum = 0;
  candles.forEach((candle, index) => {
    const close = candle.close;
    max = Math.max(max, close);
    sum += close - (index >= averageWeeks ? candles[index - averageWeeks].close : 0);
    if (index < averageWeeks - 1) return;
    const drawdown = close / max - 1;
    const averageGap = close / (sum / averageWeeks) - 1;
    const later = candles[index + yearWeeks];
    out.push({
      date: candle.time,
      close,
      drawdown,
      averageGap,
      situation: drawdown <= bigDrop ? "caida" : averageGap >= 0 ? "arriba" : "abajo",
      next: later ? later.close / close - 1 : null,
    });
  });
  return out;
}

function outcomes(weeks: Week[], situation: IndexSituation | null): OutcomeStats | null {
  const values: number[] = [];
  let episodes = 0;
  let previous = -Infinity;
  weeks.forEach((week, index) => {
    if (week.next == null || (situation && week.situation !== situation)) return;
    values.push(week.next);
    if (index - previous > INDEX_RULES.episodeGapWeeks) episodes += 1;
    previous = index;
  });
  if (values.length < INDEX_RULES.minWeeks) return null;
  values.sort((a, b) => a - b);
  return {
    weeks: values.length,
    episodes,
    winRate: values.filter((value) => value > 0).length / values.length,
    median: values[Math.floor(values.length / 2)],
    bad: values[Math.floor(values.length / 10)],
  };
}

async function readIndex(config: IndexConfig): Promise<IndexRow> {
  const symbol = config.history ?? config.etf;
  const [quote, etf, level, long] = await Promise.all([
    fetchQuote(config.etf),
    fetchWeekly(config.etf),
    fetchQuote(symbol),
    fetchWeekly(symbol),
  ]);
  const candles = long.candles.slice();
  const last = candles.pop();
  if (!last) throw new Error("sin historia");
  candles.push({ ...last, close: level.price });

  const weeks = readWeeks(candles);
  const now = weeks.at(-1);
  const always = outcomes(weeks, null);
  const yearAgo = candles.at(-1 - INDEX_RULES.yearWeeks);
  if (!now || !always || !yearAgo) throw new Error("historia corta");
  const top = candles.reduce((best, candle) => (candle.close > best.close ? candle : best));
  const years = (Date.parse(now.date) - Date.parse(candles[0].time)) / (365.25 * 86_400_000);

  return {
    etf: config.etf,
    name: config.name,
    about: config.about,
    price: quote.price,
    priceAt: quote.at,
    changePct: quote.changePct,
    ath: etf.candles.reduce((max, candle) => Math.max(max, candle.high), quote.dayHigh),
    drawdown: now.drawdown,
    athDate: top.time,
    averageGap: now.averageGap,
    year: now.close / yearAgo.close - 1,
    since: candles[0].time,
    situation: now.situation,
    solid: always.winRate >= INDEX_RULES.solidWinRate && years >= INDEX_RULES.solidYears,
    similar: outcomes(weeks, now.situation),
    always,
  };
}

/** Un índice que falla no tumba al resto. */
export async function readIndices(): Promise<IndicesPayload> {
  const results = await Promise.allSettled(INDICES.map(readIndex));
  const rows: IndexRow[] = [];
  const failed: string[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") rows.push(result.value);
    else failed.push(INDICES[index].etf);
  });
  return { generatedAt: new Date().toISOString(), rows, failed };
}
