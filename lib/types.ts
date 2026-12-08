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

/**
 * Flujo de caja del Tesoro por subastas, en miles de millones de USD.
 * Positivo: vence más de lo que vende, devuelve dólares al mercado.
 * Negativo: vende más de lo que vence, los saca.
 */
export interface TreasuryDay {
  /** Día de liquidación, YYYY-MM-DD. */
  date: string;
  bills: number;
  coupons: number;
  net: number;
  /** Anunciado pero todavía no liquidado. */
  forecast: boolean;
}

export interface TreasuryWeek {
  /** Lunes de la semana, YYYY-MM-DD. */
  week: string;
  bills: number;
  coupons: number;
  net: number;
  forecast: boolean;
}

export interface TreasuryFlow {
  /** Liquidaciones de hoy en adelante (lo ya anunciado). */
  upcoming: TreasuryDay[];
  upcomingNet: number | null;
  last4wNet: number | null;
  weeks: TreasuryWeek[];
  /** Último día con subasta anunciada. */
  forecastUntil: string | null;
  error: string | null;
}

export interface LiquidityPayload {
  generatedAt: string;
  regime: RegimeResult;
  metrics: LiquidityMetric[];
  /** Liquidez neta semanal para el gráfico principal. */
  netLiquidity: SeriesPoint[];
  netLiquidityError: string | null;
  treasury: TreasuryFlow;
  /** Series que fallaron, por id de FRED. */
  failed: string[];
}

/** Estado de un indicador de la pestaña Crash. */
export type CrashStatus = "alerta" | "vigilar" | "margen" | "sin-datos";

export interface CrashIndicator {
  key: string;
  label: string;
  /** Valor ya formateado para mostrar. */
  value: string;
  date: string | null;
  status: CrashStatus;
  statusLabel: string;
  /** Qué significa el número hoy, en una o dos frases. */
  note: string;
  /** Contexto histórico, p. ej. "Antes de 2000 · 2008 · 2022: 28% · 36% · 24%". */
  history: string | null;
  spark: SeriesPoint[];
  /** true cuando que suba es la mala noticia (para colorear el sparkline). */
  inverted: boolean;
  source: string;
  /** Dato cargado a mano en lib/crash-config.ts. */
  manual: boolean;
  error: string | null;
}

export interface CrashMethod {
  title: string;
  /** "jun-2027 → feb-2028" o similar. */
  range: string;
  detail: string;
  /** YYYY-MM-01 o null si el método no puede ubicar la ventana. */
  start: string | null;
  end: string | null;
}

export type CrashPhase = "antes" | "dentro" | "despues" | "sin-datos";

export interface CrashWindow {
  start: string | null;
  end: string | null;
  /** "2T-2027 → 1T-2028". */
  label: string;
  /** "jun-2027 → feb-2028", o null sin datos. */
  range: string | null;
  monthsToStart: number | null;
  phase: CrashPhase;
  /** Lo más temprano según los beneficios, YYYY-MM-01. */
  earliest: string | null;
}

export interface CrashPrediction {
  /** Fecha central (giro del spread + 18 meses), YYYY-MM-01. null si el spread no giró. */
  date: string | null;
  /** "jul-2027" o "sin giro todavía". */
  label: string;
  rangeStart: string | null;
  rangeEnd: string | null;
  /** "ene-2027 → ene-2028". */
  range: string | null;
  /** Mes en que el spread pasó de subir a bajar. */
  turnDate: string | null;
  monthsTo: number | null;
  phase: CrashPhase;
  detail: string;
  /**
   * Correlación spread → beneficios recalculada con los datos de hoy:
   * el adelanto que mejor ajusta y cuánto da en el de la regla (18 meses).
   */
  correlation: {
    bestMonths: number;
    bestR: number;
    ruleMonths: number;
    ruleR: number | null;
  } | null;
}

export interface CrashPayload {
  generatedAt: string;
  /** Giro del spread corp. 10a − Tesoro 2a + 18 meses (12–24). */
  prediction: CrashPrediction;
  window: CrashWindow;
  methods: CrashMethod[];
  /** Tasa ↑ y bolsa ↑ a la vez: la divergencia que precedió a 2000 y 2008. */
  divergence: RegimeRule;
  accelerators: RegimeRule[];
  delayers: RegimeRule[];
  indicators: CrashIndicator[];
  charts: {
    /** S&P 500 semanal (últimos 10 años, FRED). */
    sp500: SeriesPoint[];
    /** Tasa Aaa semanal. */
    aaa: SeriesPoint[];
    /** Beneficios a/a trimestrales, %. */
    profitsYoy: SeriesPoint[];
    /** Spread corp 10a − UST 2a con la fecha corrida 18 meses hacia adelante. */
    spreadLead: SeriesPoint[];
    /** Desde esta fecha el spread corrido ya es proyección (más allá de hoy). */
    projectedFrom: string;
  };
  /** Series que fallaron, por id de FRED. */
  failed: string[];
}

/** Valuación de un token: market cap contra revenue anual. Montos en millones de USD. */
export interface ValuationRow {
  ticker: string;
  sector: string;
  group: "red" | "app";
  mcapM: number | null;
  fdvM: number | null;
  /** Revenue de los últimos 12 meses (DefiLlama). */
  revenue1yM: number | null;
  /** Últimos 30 días llevados a un año: el ritmo actual. */
  revenueRunM: number | null;
  /** Lo que llega al holder del token en 12 meses (buybacks, staking, quema). */
  holders1yM: number | null;
  /** Market cap / revenue 12 meses. null sin revenue suficiente. */
  ps: number | null;
  /** Cuánto se aparta el P/S de la mediana de su grupo: −0,4 = 40 % más barato. */
  vsGroup: number | null;
  band: string | null;
  bandLabel: string;
  /** Por qué no hay múltiplo, si no lo hay. */
  note: string | null;
}

export interface ValuationPayload {
  generatedAt: string;
  rows: ValuationRow[];
  /** Mediana del P/S por grupo. */
  medians: { red: number | null; app: number | null };
  /** Fuentes que fallaron. */
  failed: string[];
}

/** Un punto del ciclo leído de los datos: cierre diario, MVRV y miedo ese día. */
export interface CycleAnchor {
  date: string;
  price: number;
  mvrv: number | null;
  /** Índice de miedo y codicia (desde 2018). */
  fng: number | null;
}

/** Un ciclo de halving medido sobre el precio diario. */
export interface CycleRecord {
  halving: string;
  /** Piso del bear anterior; null en el primer ciclo medido. */
  prevBottom: CycleAnchor | null;
  rallyStart: CycleAnchor;
  preHigh: CycleAnchor;
  /** Primer cierre sobre el máximo histórico anterior después del halving. */
  breakout: CycleAnchor | null;
  top: CycleAnchor;
  /** Piso del bear; null mientras el ciclo sigue abierto. */
  bottom: CycleAnchor | null;
  bearDays: number | null;
  /** Caída del techo al piso, positiva: 0,77 = −77 %. */
  drawdown: number | null;
  /** Techo contra el techo del ciclo anterior. */
  topMultiple: number | null;
  /** Entra en la proyección de fechas (desde 2016). */
  inModel: boolean;
}

export interface SparkPoint {
  time: string;
  value: number;
}

export interface CycleHistoryPayload {
  /** Último día con datos de Coin Metrics. */
  asOf: string | null;
  cycles: CycleRecord[];
  projection: {
    /** Caída esperada del bear: de la extrapolación (shallow) a la última (deep). */
    drawdown: { shallow: number; deep: number } | null;
    /** Techo esperado contra el último techo. */
    topMultiple: { low: number; high: number } | null;
  };
  mvrv: {
    date: string;
    value: number;
    price: number;
    /** Precio realizado: lo que pagó en promedio cada BTC la última vez que se movió. */
    realizedPrice: number;
    spark: SparkPoint[];
  } | null;
  fearGreed: {
    date: string;
    value: number;
    label: string;
    avg7: number;
    spark: SparkPoint[];
  } | null;
  failed: string[];
}
