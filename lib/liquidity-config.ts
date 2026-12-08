// Config de la pestaña Liquidez. Umbrales y calendario acá para poder ajustarlos
// sin tocar la lógica.

export const FRED_OBSERVATIONS_URL = "https://api.stlouisfed.org/fred/series/observations";
export const STABLECOINS_URL = "https://stablecoins.llama.fi/stablecoincharts/all";

/** Subastas del Tesoro: historia (Fiscal Data) y lo anunciado (TreasuryDirect). */
export const TREASURY_AUCTIONS_URL =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/auctions_query";
export const TREASURY_ANNOUNCED_URL =
  "https://www.treasurydirect.gov/TA_WS/securities/announced?format=json";
/** Desde cuándo pedimos subastas; alcanza para un año de barras con margen. */
export const TREASURY_HISTORY_START = "2025-06-01";
/** Semanas que mostramos en el gráfico de barras del Tesoro. */
export const TREASURY_WEEKS = 52;

/** Los datos de la Fed son semanales: 6 h de caché alcanza y sobra. */
export const LIQUIDITY_REVALIDATE_SECONDS = 6 * 60 * 60;

/** El gráfico arranca en 2019; pedimos antes para tener los deltas del primer punto. */
export const LIQUIDITY_FETCH_START = "2017-01-01";
export const LIQUIDITY_CHART_START = "2019-01-01";

/** Puntos que mandamos al cliente para las series diarias (sparklines). */
export const DAILY_SPARK_POINTS = 180;

/**
 * Unidades tal como las publica FRED. `toBillions` lleva todo a miles de
 * millones de USD; las series de tasas quedan en % y no se escalan.
 */
export const FRED_SERIES = {
  walcl: { id: "WALCL", toBillions: 1 / 1000, label: "Balance de la Fed" },
  tga: { id: "WTREGEN", toBillions: 1 / 1000, label: "Tesoro en la Fed (TGA)" },
  rrp: { id: "RRPONTSYD", toBillions: 1, label: "Repos reversos (RRP)" },
  reserves: { id: "WRESBAL", toBillions: 1 / 1000, label: "Reservas bancarias" },
  m2: { id: "M2SL", toBillions: 1, label: "M2" },
  hySpread: { id: "BAMLH0A0HYM2", toBillions: 1, label: "Spread high yield" },
  sofr: { id: "SOFR", toBillions: 1, label: "SOFR" },
  iorb: { id: "IORB", toBillions: 1, label: "IORB" },
  dff: { id: "DFF", toBillions: 1, label: "Tasa de fondos federales" },
  dxy: { id: "DTWEXBGS", toBillions: 1, label: "Índice del dólar amplio" },
} as const;

export type FredKey = keyof typeof FRED_SERIES;

export const LIQUIDITY_THRESHOLDS = {
  /** Liquidez neta, variación de 13 semanas, en miles de millones de USD. */
  contractingNet13wB: -150,
  expandingNet13wB: 150,
  /** M2 interanual, en %. */
  expandingM2YoyPct: 0,
  /** Balance de la Fed: suba semanal mínima y cuántas semanas seguidas. */
  strongWeeklyWalclB: 50,
  strongWeeklyWalclWeeks: 3,
  /** Liquidez neta, variación de 4 semanas, en miles de millones de USD. */
  strongNet4wB: 300,
  /** Estrés: spread HY en % y SOFR − IORB en puntos básicos. */
  stressHySpreadPct: 5,
  stressSofrIorbBp: 10,
} as const;

/**
 * Avisos. El dato de la Fed cambia una vez por semana: el aviso se ata a la
 * fecha del dato, no al reloj, así cada reporte avisa a lo sumo una vez.
 */
export const LIQUIDITY_ALERT = {
  /** Salto de la liquidez neta en una semana que amerita avisar, en miles de millones. */
  weeklyNetJumpB: 100,
  /** Salto del balance de la Fed en una semana que amerita avisar. */
  weeklyWalclJumpB: 50,
  /** Día anunciado en que el Tesoro devuelve al menos esto, en miles de millones. */
  treasuryReturnDayB: 20,
  /** Regímenes que avisan aunque sea lo primero que ve el navegador. */
  loudRegimes: ["fuerte", "expandiendo"] as const,
} as const;

export const ALERT_SEEN_KEY = "liq-alert-seen";

/** H.4.1: la Fed publica los jueves 16:30 ET. */
export const FED_RELEASE_NOTE = "Próxima actualización de la Fed: jueves 18:30 (ARG)";

export interface FomcMeeting {
  /** ISO del primer día de la reunión. */
  start: string;
  /** ISO del día de la decisión (último día). */
  end: string;
  /** Reunión con proyecciones económicas (SEP). */
  projections: boolean;
}

/**
 * Calendario oficial del FOMC (federalreserve.gov/monetarypolicy/fomccalendars.htm).
 * Cada fecha es tentativa hasta la reunión anterior: actualizar a mano una vez al año.
 */
export const FOMC_MEETINGS: FomcMeeting[] = [
  { start: "2026-01-27", end: "2026-01-28", projections: false },
  { start: "2026-03-17", end: "2026-03-18", projections: true },
  { start: "2026-04-28", end: "2026-04-29", projections: false },
  { start: "2026-06-16", end: "2026-06-17", projections: true },
  { start: "2026-07-28", end: "2026-07-29", projections: false },
  { start: "2026-09-15", end: "2026-09-16", projections: true },
  { start: "2026-10-27", end: "2026-10-28", projections: false },
  { start: "2026-12-08", end: "2026-12-09", projections: true },
  { start: "2027-01-26", end: "2027-01-27", projections: false },
  { start: "2027-03-16", end: "2027-03-17", projections: true },
  { start: "2027-04-27", end: "2027-04-28", projections: false },
  { start: "2027-06-08", end: "2027-06-09", projections: true },
  { start: "2027-07-27", end: "2027-07-28", projections: false },
  { start: "2027-09-14", end: "2027-09-15", projections: true },
  { start: "2027-10-26", end: "2027-10-27", projections: false },
  { start: "2027-12-07", end: "2027-12-08", projections: true },
];

export const LIQUIDITY_DISCLAIMER =
  "Indicadores informativos, no son señales de compra ni asesoramiento financiero.";

export const LIQUIDITY_RANGES = [
  { key: "1a", label: "1A", years: 1 },
  { key: "3a", label: "3A", years: 3 },
  { key: "all", label: "Todo", years: null },
] as const;

export type LiquidityRangeKey = (typeof LIQUIDITY_RANGES)[number]["key"];

export const LIQUIDITY_COLORS = {
  net: "#d4b46a",
  btc: "#7ec8e3",
  up: "#5fbf8f",
  down: "#c45c4a",
} as const;
