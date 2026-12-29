import type { CriterionGroup, StockVerdict } from "@/lib/stocks-types";

/** Lista que se escanea. Cualquier otra que cotice en EE.UU. se abre con el buscador. */
export const WATCHLIST = [
  // Cumplían los 6 al evaluar el S&P 500 y el S&P 400 (28/12/2026).
  "NVDA", "GOOGL", "AMZN", "AVGO", "META", "MU", "AMD", "PLTR", "COST", "CVX",
  "ANET", "RTX", "CRWD", "AMAT", "LRCX", "ADI", "COP", "FTNT", "MRVL", "CB",
  "NEM", "GD", "VLO", "PSX", "MNST", "TRV", "DASH", "EOG", "INTU", "DDOG",
  "MPWR", "ALL", "TEL", "AME", "KEYS", "A", "COHR", "VEEV", "CBOE", "HIG",
  "RMD",
  // Cumplían los 6 al evaluar las extranjeras grandes y las 140 mayores del S&P 500 (29/12/2026).
  "GEV", "BLK", "SPOT", "SNDK", "CNQ", "AEM", "SU", "B", "FNV",
  // Cumplían 5 de 6, valen más de US$ 32 mil M y son buenas en los extras.
  "LLY", "MSFT", "MA", "PG", "KO", "NFLX", "PM", "AMGN", "PEP", "QCOM",
  "UNP", "ISRG", "VRTX", "LMT", "ACN", "MDT", "MPC", "CTAS", "SHW", "ADBE",
  "CDNS", "FDX", "COR", "GWW", "NXPI", "EW", "CMI", "FAST", "IDXX", "IQV",
  "YUM", "FIX", "CIEN", "TER", "ODFL",
  // Conocidas que cumplían 5 de 6 (29/12/2026).
  "TSM", "SKHY", "ASML", "AZN", "SAP", "SHOP", "PGR", "BKNG", "ABNB", "NTES",
  "MELI", "NU",
  // Las que faltaban de las 20 más grandes del S&P 500 y otras conocidas.
  "BRK-B", "JPM", "V", "XOM", "ABBV", "AXP", "MCD", "PBR", "YPF",
  // Conocidas o buenas solo en los extras: se ven sacando el filtro.
  "AAPL", "TSLA", "CRM", "ORCL", "INTC", "NOW", "PYPL", "WMT", "HD", "NKE",
  "DIS", "LULU", "CMG", "JNJ", "PFE", "ZTS", "PAYC", "KLAC", "FDS", "PAYX",
  "SPGI", "TXN", "MCO", "MTD", "ADP", "CSCO", "GRMN", "QLYS",
] as const;

/** Umbrales de los criterios. */
export const LIMITS = {
  /** Los 6 de la clase. */
  marketCapM: 32_000,
  debtToEquity: 0.6,
  institutional: 60,
  /** Los complementarios. */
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

/**
 * Su caja operativa incluye la plata que los clientes dejan en la billetera
 * (Mercado Pago): no es del dueño, y con ella el valor estimado sale inflado.
 */
export const HOLDS_CUSTOMER_CASH: string[] = ["MELI", "SE"];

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
  group: CriterionGroup;
  label: string;
  short: string;
  rule: string;
  why: string;
}

export const CRITERIA: CriterionMeta[] = [
  {
    key: "tamano",
    group: "clase",
    label: "Empresa grande",
    short: "Tamaño",
    rule: "Capitalización de US$ 32 mil M o más",
    why: "Una empresa grande y consolidada aguanta mejor una crisis.",
  },
  {
    key: "deuda-patrimonio",
    group: "clase",
    label: "Poca deuda",
    short: "D/E",
    rule: "Deuda ÷ patrimonio de 0,6 o menos",
    why: "Que el negocio se sostenga con lo propio y no con plata prestada.",
  },
  {
    key: "institucionales",
    group: "clase",
    label: "Fondos adentro",
    short: "Instit.",
    rule: "60% o más en manos de instituciones",
    why: "Si los grandes fondos la tienen, ya pasó el filtro de muchos analistas.",
  },
  {
    key: "ventas",
    group: "clase",
    label: "Ventas en alza",
    short: "Ventas",
    rule: "Más que hace 5 años y que el promedio de los últimos 3",
    why: "Sin vender más, tarde o temprano deja de ganar más.",
  },
  {
    key: "ganancia",
    group: "clase",
    label: "Ganancia neta en alza",
    short: "Ganancia",
    rule: "Positiva, más que hace 5 años y que el promedio de los últimos 3",
    why: "Vender más solo sirve si queda más plata al final.",
  },
  {
    key: "caja",
    group: "clase",
    label: "Caja en alza",
    short: "Caja",
    rule: "Más que hace 5 años y que el promedio de los últimos 3",
    why: "La caja paga deudas, compras y crisis sin pedirle nada a nadie.",
  },
  {
    key: "roe",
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
    group: "calidad",
    label: "Margen bruto",
    short: "M. bruto",
    rule: "≥ 40%",
    why: "Si puede cobrar mucho más de lo que le cuesta producir, tiene poder de precio.",
  },
  {
    key: "margen-neto",
    group: "calidad",
    label: "Margen neto",
    short: "M. neto",
    rule: "≥ 20%",
    why: "Lo que queda de cada venta después de gastos, intereses e impuestos.",
  },
  {
    key: "deuda",
    group: "calidad",
    label: "Deuda pagable",
    short: "Deuda",
    rule: "Deuda de largo plazo ≤ 4 años de ganancia",
    why: "Una empresa sana podría cancelar su deuda con pocos años de ganancias.",
  },
  {
    key: "consistencia",
    group: "calidad",
    label: "Ganancias consistentes",
    short: "Consist.",
    rule: "Hasta 10 años sin pérdidas y ganando más que al principio",
    why: "Buffett evita los negocios que no puede predecir y las empresas en recuperación.",
  },
  {
    key: "capex",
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

/** Los 6 fundamentales de la clase. Los otros 10 son extras y definen el veredicto. */
export const CORE_KEYS = CRITERIA.filter((item) => item.group === "clase").map((item) => item.key);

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
