import type { Candle } from "@/lib/types";

/** Un valor con la fecha de cierre del período al que corresponde. */
export interface DatedValue {
  end: string;
  value: number;
}

/** Cantidad de acciones tal como se presentó: `filed` permite ajustar splits. */
export interface ShareCount extends DatedValue {
  filed: string;
}

export type BalanceSource = "SEC" | "Yahoo" | "SEC y Yahoo";

/** Lo que se saca de los balances, ya resumido. Montos en USD. */
export interface CompanyFacts {
  name: string;
  industry: string;
  /** Bancos y aseguradoras: deuda, margen bruto y capex no significan lo mismo. */
  financial: boolean;
  /** De dónde sale el balance; sin valor es la SEC. */
  source?: BalanceSource;
  /** Cierre del último trimestre presentado. */
  asOf: string;
  revenueTtm: DatedValue | null;
  grossProfitTtm: DatedValue | null;
  /** Piso del margen bruto cuando la empresa no informa el costo de ventas. */
  operatingIncomeTtm: DatedValue | null;
  netIncomeTtm: DatedValue | null;
  cashFlowTtm: DatedValue | null;
  capexTtm: DatedValue | null;
  equity: DatedValue | null;
  longTermDebt: DatedValue | null;
  /** Activo menos patrimonio: todo lo que debe. Techo de la deuda si no la informa. */
  liabilities: DatedValue | null;
  shares: ShareCount | null;
  /** Diluidas de unos 5 años atrás. */
  sharesBefore: ShareCount | null;
  /** Años fiscales, del más viejo al más nuevo. */
  revenueYears: DatedValue[];
  netIncomeYears: DatedValue[];
  /** Caja más inversiones de corto plazo: cierres de año y, al final, el último balance. */
  cash: DatedValue[];
  freeCashYears: DatedValue[];
  roeYears: DatedValue[];
}

export type CriterionStatus = "pass" | "fail" | "unknown" | "na";
export type CriterionGroup = "clase" | "calidad" | "precio";

export interface CriterionResult {
  key: string;
  status: CriterionStatus;
  /** Valor medido, listo para mostrar. */
  value: string;
  detail: string;
}

export type StockVerdict =
  | "oportunidad"
  | "buena-justa"
  | "buena-cara"
  | "regular"
  | "floja"
  | "sin-datos";

export interface StockRow {
  ticker: string;
  name: string;
  industry: string;
  price: number;
  changePct: number | null;
  /** Hora de la última operación (ISO). */
  priceAt: string;
  ath: number;
  athDate: string;
  /** Fracción negativa: −0,42 = 42 % abajo del máximo histórico. */
  drawdown: number;
  asOf: string;
  source: BalanceSource;
  marketCapM: number | null;
  pe: number | null;
  freeCashYield: number | null;
  treasury10y: number | null;
  intrinsicValue: number | null;
  growthUsed: number | null;
  criteria: CriterionResult[];
  /** De los 10 complementarios, cuántos cumple. */
  passed: number;
  /** De los 10 complementarios, cuántos se pudieron medir. */
  measured: number;
  verdict: StockVerdict;
}

export interface StockCandles {
  weekly: Candle[];
  daily: Candle[];
}

/** Cómo suele irle a este tipo de negocio en una recesión. */
export interface Recession {
  level: "beneficia" | "resiste" | "medio" | "sufre";
  why: string;
}

/** Fracciones negativas: −0,58 = cayó 58 %. */
export interface CrisisFall {
  label: string;
  fall: number;
  market: number;
}

/** Qué hace con lo que gana. Montos en USD de los últimos 12 meses informados. */
export interface StockPayout {
  /** null si no se pudo leer si recompra y no paga dividendos. */
  policy: "ambas" | "dividendos" | "recompras" | "ninguna" | null;
  dividendYield: number;
  /** Sin los pagos extraordinarios, que van aparte. */
  dividendPerShare: number;
  specialPerShare: number;
  /** A Yahoo le faltan pagos: el total es de Finviz y no se sabe cada cuánto paga. */
  incomplete: boolean;
  paymentsPerYear: number;
  yearsPaying: number;
  lastDividend: string | null;
  asOf: string | null;
  netIncome: number | null;
  dividends: number | null;
  buybacks: number | null;
  investment: number | null;
}

export interface StockProfile {
  sector: string | null;
  industry: string | null;
  recession: Recession | null;
  about: string | null;
  aboutLanguage: "es" | "en";
  crises: CrisisFall[];
  payout: StockPayout | null;
}

/** Resultado del buscador. */
export interface StockMatch {
  ticker: string;
  name: string;
}
