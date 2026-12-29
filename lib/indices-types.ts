/** caida: 20% o más bajo el máximo. arriba / abajo: respecto del promedio de 40 semanas. */
export type IndexSituation = "caida" | "arriba" | "abajo";

/** Qué pasó 12 meses después. Fracciones, no porcentajes. */
export interface OutcomeStats {
  weeks: number;
  /** Momentos distintos en los que se dio. */
  episodes: number;
  winRate: number;
  median: number;
  /** Uno de cada 10 casos terminó así o peor. */
  bad: number;
}

export interface IndexRow {
  etf: string;
  name: string;
  about: string;
  /** Precio del ETF en USD. */
  price: number;
  priceAt: string;
  changePct: number | null;
  /** Máximo del ETF, para el gráfico. */
  ath: number;
  /** Lo que sigue sale de la serie con más historia (el índice, si está). */
  drawdown: number;
  athDate: string;
  averageGap: number;
  year: number;
  since: string;
  situation: IndexSituation;
  solid: boolean;
  similar: OutcomeStats | null;
  always: OutcomeStats;
}

export interface IndicesPayload {
  generatedAt: string;
  rows: IndexRow[];
  failed: string[];
}
