import type { CriterionGroup, StockVerdict } from "@/lib/stocks-types";

/** Lista que se escanea. Cualquier otra que presente balances 10-K se abre con el buscador. */
export const WATCHLIST = [
  "NVDA", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "AVGO", "AMD", "TSLA", "NFLX",
  "ADBE", "CRM", "ORCL", "INTC", "QCOM", "INTU", "NOW", "MA", "PYPL", "KO",
  "PEP", "PG", "COST", "WMT", "HD", "NKE", "DIS", "LULU", "CMG", "JNJ",
  "LLY", "PFE", "CVX",
  // Salieron de evaluar unas 100 empresas: cumplen los 6 fundamentales (26/12/2026).
  "ZTS", "AMAT", "LRCX", "PAYC", "KLAC", "FDS", "PAYX", "RMD", "SPGI", "TXN",
  "MCO", "MTD", "IDXX", "ADP", "FTNT", "CSCO",
  // 5 de 6: la SEC no trae su deuda de largo plazo, así que ese dato queda sin medir.
  "ISRG", "MPWR", "MNST", "GRMN", "QLYS",
] as const;

/** Umbrales de los criterios. */
export const LIMITS = {
  roe: 0.15,
  roeYears: 5,
  roeYearsNeeded: 4,
  grossMargin: 0.4,
  netMargin: 0.2,
  debtYears: 4,
  earningsYears: 10,
  earningsYearsMin: 5,
  capexShare: 0.5,
  /** Se compra solo si cotiza a 75 % del valor estimado o menos. */
  marginOfSafety: 0.25,
} as const;

/** Supuestos del valor intrínseco (flujo de caja descontado a 10 años). */
export const DCF = { discount: 0.1, maxGrowth: 0.15, terminal: 0.03 } as const;

/** Desde acá se considera "muy por debajo" del máximo. */
export const DEEP_DRAWDOWN = -0.3;

/** Con menos criterios de calidad medidos no se da veredicto. */
export const MIN_QUALITY_MEASURED = 5;
export const GOOD_QUALITY = 0.6;
export const FAIR_QUALITY = 0.4;

export interface CriterionMeta {
  key: string;
  /** Uno de los 6 fundamentales que tiene que cumplir la lista principal. */
  core?: boolean;
  group: CriterionGroup;
  label: string;
  short: string;
  rule: string;
  why: string;
}

export const CRITERIA: CriterionMeta[] = [
  {
    key: "roe",
    core: true,
    group: "calidad",
    label: "ROE alto",
    short: "ROE",
    rule: "≥ 15% en los últimos 12 meses",
    why: "Ganancia neta ÷ patrimonio: cuánto rinde cada dólar que los dueños dejaron adentro.",
  },
  {
    key: "roe-sostenido",
    group: "calidad",
    label: "ROE sostenido",
    short: "ROE 5a",
    rule: "≥ 15% en al menos 4 de los últimos 5 años",
    why: "Un año bueno lo tiene cualquiera. Repetirlo sugiere una ventaja competitiva.",
  },
  {
    key: "margen-bruto",
    core: true,
    group: "calidad",
    label: "Margen bruto",
    short: "M. bruto",
    rule: "≥ 40%",
    why: "Si puede cobrar mucho más de lo que le cuesta producir, tiene poder de precio.",
  },
  {
    key: "margen-neto",
    core: true,
    group: "calidad",
    label: "Margen neto",
    short: "M. neto",
    rule: "≥ 20%",
    why: "Lo que queda de cada venta después de gastos, intereses e impuestos.",
  },
  {
    key: "deuda",
    core: true,
    group: "calidad",
    label: "Deuda pagable",
    short: "Deuda",
    rule: "Deuda de largo plazo ≤ 4 años de ganancia",
    why: "Una empresa sana podría cancelar su deuda con pocos años de ganancias.",
  },
  {
    key: "consistencia",
    core: true,
    group: "calidad",
    label: "Ganancias consistentes",
    short: "Consist.",
    rule: "Hasta 10 años sin pérdidas y ganando más que al principio",
    why: "Buffett evita los negocios que no puede predecir y las empresas en recuperación.",
  },
  {
    key: "capex",
    core: true,
    group: "calidad",
    label: "Poca inversión obligada",
    short: "Capex",
    rule: "Capex ≤ 50% de la ganancia neta",
    why: "Si tiene que gastar todo en fábricas y equipos, la ganancia no llega al dueño.",
  },
  {
    key: "recompras",
    group: "calidad",
    label: "Recompra acciones",
    short: "Recompra",
    rule: "Menos acciones que hace 5 años",
    why: "Con menos acciones en circulación, tu parte del negocio crece sin poner plata.",
  },
  {
    key: "rendimiento",
    group: "precio",
    label: "Rinde más que un bono",
    short: "vs bono",
    rule: "Caja libre ÷ market cap ≥ Tesoro de EE.UU. a 10 años",
    why: "El bono es la alternativa sin riesgo: la acción tiene que pagar por lo menos eso.",
  },
  {
    key: "margen-seguridad",
    group: "precio",
    label: "Margen de seguridad",
    short: "M. seg.",
    rule: "Precio al menos 25% por debajo del valor estimado",
    why: "Comprar un dólar por 75 centavos deja lugar para equivocarse en la cuenta.",
  },
];

/** Los 6 fundamentales del negocio. El precio se mira aparte, con la zona de compra. */
export const CORE_KEYS = CRITERIA.filter((item) => item.core).map((item) => item.key);

export const VERDICT_LABEL: Record<StockVerdict, string> = {
  oportunidad: "Buena y barata",
  "buena-justa": "Buena, precio razonable",
  "buena-cara": "Buena, sin descuento",
  regular: "Regular",
  floja: "Floja",
  "sin-datos": "Datos insuficientes",
};

export const FACTS_REVALIDATE_SECONDS = 12 * 60 * 60;
export const QUOTE_REVALIDATE_SECONDS = 60;
export const HISTORY_REVALIDATE_SECONDS = 60 * 60;

/** Refresco de la lista y de la acción abierta. */
export const LIST_REFRESH_MS = 5 * 60_000;
export const OPEN_REFRESH_MS = 60_000;
/** Pedidos simultáneos: la SEC admite 10 por segundo. */
export const LOAD_CONCURRENCY = 6;
