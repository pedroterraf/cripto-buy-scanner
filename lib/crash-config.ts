// Config de la pestaña Crash. Umbrales, referencias históricas y los datos que
// no tienen API pública (emisión de bonos de las hyperscalers) viven acá para
// ajustarlos sin tocar la lógica.

/** Series de FRED que usa la pestaña. Todas en su unidad original. */
export const CRASH_SERIES = {
  /** Moody's Aaa diaria, %. */
  aaa: { id: "DAAA", start: "2007-01-01" },
  /** Deuda (títulos + préstamos) de empresas no financieras, millones de USD, trimestral. */
  debt: { id: "BCNSDODNS", start: "1989-01-01" },
  /** Valor de mercado de las acciones de esas empresas, millones de USD, trimestral. */
  equity: { id: "NCBEILQ027S", start: "1989-01-01" },
  /** Beneficios corporativos después de impuestos, miles de millones SAAR, trimestral. */
  profits: { id: "CP", start: "1989-01-01" },
  /** Bono corporativo de alta calidad a 10 años (curva HQM), %, mensual. */
  corp10: { id: "HQMCB10YR", start: "1989-01-01" },
  /** Tesoro a 2 años, %, mensual. */
  ust2: { id: "GS2", start: "1989-01-01" },
  /** S&P 500 diario. FRED solo publica los últimos 10 años. */
  sp500: { id: "SP500", start: "2015-01-01" },
  /** Tasa de fondos federales efectiva, diaria. */
  dff: { id: "DFF", start: "2024-01-01" },
} as const;

export type CrashSeriesKey = keyof typeof CRASH_SERIES;

/**
 * Trimestres de los picos de bolsa antes de cada crash. Se usan para mostrar
 * cuánto valía cada ratio justo antes, calculado con los mismos datos.
 */
export const PRE_CRASH_PEAKS = [
  { label: "2000", quarter: "2000-01-01" },
  { label: "2008", quarter: "2007-07-01" },
  { label: "2022", quarter: "2021-10-01" },
] as const;

export const CRASH_THRESHOLDS = {
  /** Tasa Aaa: nivel de alerta y nivel que adelanta el crash, en %. */
  aaaAlertPct: 6,
  aaaTriggerPct: 6.5,
  /** Suba en 12 meses de la tasa Aaa que ya es alerta, en puntos porcentuales. */
  aaaRise12mPp: 0.75,
  /** Deuda / valor en bolsa: cerca del mínimo histórico (tolerancia en pp). */
  debtToEquityNearLowPp: 1.5,
  /** Deuda / beneficios en años: desde acá ya no hay margen (nivel de 2007). */
  debtToProfitsAlert: 4.3,
  debtToProfitsWatch: 4,
  /** Beneficios a/a: bajo esto ya no compran tiempo, y negativos adelantan el crash. */
  profitsWatchPct: 15,
  profitsTriggerPct: 0,
  /** Spread corp 10a − UST 2a: promedio de 3 meses y tolerancia para la meseta. */
  spreadSmoothMonths: 3,
  spreadPlateauTolPp: 0.1,
  spreadPeakLookbackMonths: 36,
  /** La Fed "bajando tasas": caída de la tasa de fondos en 6 meses, en pp. */
  fedCut6mPp: 0.25,
} as const;

/**
 * Ventanas de tiempo. Son analogías con pocos casos (n = 2–4): marcan un
 * rango razonable, no una fecha.
 */
export const CRASH_TIMING = {
  /** Rezago del método "giro de beneficios" del artifact (spread corrido 18 meses). */
  spreadLeadMonths: 18,
  /**
   * Predicción principal: desde que el spread pasa de subir a bajar, el crash
   * llega en promedio 18 meses después, entre 12 y 24.
   */
  turnLeadMonths: { avg: 18, min: 12, max: 24 },
  /** Meses de la meseta que se proyectan (la ventana arranca acá antes del fin). */
  plateauWindowMonths: 4,
  /**
   * Divergencia (tasa Aaa ↑ con bolsa ↑): arranca en el mínimo mensual de la
   * tasa de los últimos `divergenceLookbackMonths` meses, si desde ahí la tasa
   * subió al menos `divergenceMinRisePp` y el S&P también subió.
   */
  divergenceLookbackMonths: 24,
  divergenceMinRisePp: 0.25,
  /** Adelantos que se prueban al recalcular la correlación spread → beneficios. */
  correlationMaxQuarters: 12,
  /** En 2000 y 2008, de la divergencia al pico pasaron 20 y 28 meses. */
  divergenceMonths: [20, 28] as const,
  /** Pasar de beneficios fuertes a negativos llevó 3–4 trimestres. */
  profitReversalQuarters: [3, 4] as const,
  /** El BEA publica los beneficios ~2 meses después de cerrar el trimestre. */
  profitPublishLagMonths: 2,
} as const;

/**
 * Emisión de bonos de Alphabet, Amazon, Meta, Microsoft y Oracle. No hay serie
 * pública: se carga a mano desde los reportes de bancos y Reuters.
 */
export const HYPERSCALER_ISSUANCE = {
  /** Emitido en el año en curso hasta `asOf`, miles de millones de USD. */
  ytdB: 371,
  year: 2026,
  asOf: "2026-11-04",
  /** Promedio anual 2020–2024. */
  baselineB: 28,
  history: "2020–24: ~US$28 mil M/año · 2025: US$93–121 mil M · 2027e: US$220–400 mil M",
  source: "BofA, J.P. Morgan AM, Goldman Sachs, LSEG/Reuters · carga manual",
  /** Múltiplo del promedio 2020–24 desde el que es alerta. */
  alertMultiple: 5,
  /** Avisa que el dato manual está viejo después de estos días. */
  staleDays: 45,
  /** Detonantes cualitativos: null = no hay dato, true/false según las noticias. */
  failedDeal: false as boolean | null,
  capexRevenue: null as boolean | null,
} as const;

/** Crashes pasados, del pico al piso del S&P 500 (franjas rojas en los gráficos). */
export const CRASH_PERIODS = [
  { label: "Punto-com", from: "2000-08-01", to: "2003-02-01" },
  { label: "Crisis financiera", from: "2007-10-01", to: "2009-03-01" },
  { label: "Selloff 2018", from: "2018-09-01", to: "2018-12-01" },
  { label: "Bear market 2022", from: "2021-12-01", to: "2022-10-01" },
] as const;

export const CRASH_DISCLAIMER =
  "Estimación por analogías históricas con pocos casos (n = 2–4), no una predicción. " +
  "Las fechas exactas de un crash son impredecibles. No es asesoramiento financiero.";

export const CRASH_COLORS = {
  sp500: "#e8e0d0",
  aaa: "#7ec8e3",
  profits: "#d4b46a",
  spread: "#ff7a9a",
  projected: "#ff7a9a",
  profitsUp: "#3ddc97",
  profitsDown: "#ff5a5a",
  crashBand: "rgba(255, 90, 90, 0.13)",
  projectionBand: "rgba(255, 122, 154, 0.08)",
  marker: "#ff3b5c",
} as const;
