export interface PriceZone {
  label: string;
  low: number;
  high: number;
  pct: number;
}

export interface TakeProfit {
  label: "TP1" | "TP2" | "TP3";
  price: number;
}

export type StarCount = 1 | 2 | 3 | 4 | 5;

export interface TokenPlan {
  ticker: string;
  symbol: string;
  digits: number;
  invalidation: number | null;
  zones: PriceZone[];
  tps: TakeProfit[];
  note: string;
  cycleFit: StarCount;
}

export type ScanStatus = "sell" | "buy" | "wait" | "dead";
export type SellLevel = "TP1" | "TP2" | "TP3";
export type WaitSort = "buy" | "sell";

export interface ScanRow {
  ticker: string;
  spot: number;
  digits: number;
  token: TokenPlan;
  status: ScanStatus;
  badge: string;
  fill: string;
  detail: string;
  stars: StarCount;
  active?: PriceZone;
  sellLevel?: SellLevel;
  /** El spot perforó el piso de la última zona sin cerrar debajo de la invalidación. */
  belowLadder?: boolean;
  /** % del plan sin asignar debajo de la escalera (100 − suma de las zonas). */
  reservePct?: number;
  /** Margen en % desde el spot hasta la invalidación. null si no hay INV escrita. */
  invGap?: number | null;
}

export interface Candle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface SmaPoint {
  time: string;
  value: number;
}

export type CrossRegime = "golden" | "death" | "none";

export type CrossEvent = { type: "golden" | "death"; time: string };

export interface CrossAnalysis {
  regime: CrossRegime;
  lastEvent: CrossEvent | null;
  events: CrossEvent[];
}

export type ChartTimeframe = "weekly" | "daily";

/** Unidad de un indicador de liquidez, para formatear valor y variación. */
export type LiquidityUnit = "usd-b" | "pct" | "bp" | "index";

export interface SeriesPoint {
  /** YYYY-MM-DD */
  date: string;
  value: number;
}

export interface LiquidityChange {
  label: string;
  abs: number | null;
  /** Unidad de `abs`; puede diferir de la del indicador (un spread varía en pb). */
  absUnit: LiquidityUnit;
  pct: number | null;
}

export interface LiquidityMetric {
  key: string;
  label: string;
  /** De dónde sale, p. ej. "FRED · WALCL". */
  source: string;
  hint: string;
  unit: LiquidityUnit;
  value: number | null;
  date: string | null;
  /** true cuando subir es mala noticia para la liquidez (TGA, RRP, spread, dólar). */
  inverted: boolean;
  changes: LiquidityChange[];
  spark: SeriesPoint[];
  error: string | null;
}

export type RegimeKey =
  | "fuerte"
  | "expandiendo"
  | "neutral"
  | "contrayendo"
  | "sin-datos";

export interface RegimeRule {
  label: string;
  /** null cuando falta el dato para evaluarla. */
  met: boolean | null;
  detail: string;
}

export interface RegimeResult {
  key: RegimeKey;
  label: string;
  blurb: string;
  rules: RegimeRule[];
  stressActive: boolean;
  stressRules: RegimeRule[];
}

export interface LiquidityPayload {
  generatedAt: string;
  regime: RegimeResult;
  metrics: LiquidityMetric[];
  /** Liquidez neta semanal para el gráfico principal. */
  netLiquidity: SeriesPoint[];
  netLiquidityError: string | null;
  /** Series que fallaron, por id de FRED. */
  failed: string[];
}
