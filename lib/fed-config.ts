// Config de la pestaña Fed (sección Acciones).

/** Series de FRED en su unidad original. */
export const FED_SERIES = {
  /** Rango objetivo de la Fed: techo y piso, %, diario. */
  upper: { id: "DFEDTARU", start: "2014-01-01" },
  lower: { id: "DFEDTARL", start: "2024-01-01" },
  ust2: { id: "DGS2", start: "2023-01-01" },
  ust10: { id: "DGS10", start: "2023-01-01" },
  /** Tesoro 10 años − 3 meses, pp, diario. */
  curve: { id: "T10Y3M", start: "2023-01-01" },
  /** Inflación núcleo PCE (la que mira la Fed) y CPI, índices mensuales. */
  corePce: { id: "PCEPILFE", start: "2021-01-01" },
  cpi: { id: "CPIAUCSL", start: "2021-01-01" },
  unemployment: { id: "UNRATE", start: "2021-01-01" },
  /** Regla de Sahm, pp, mensual. */
  sahm: { id: "SAHMREALTIME", start: "2021-01-01" },
  /** Condiciones financieras (Fed de Chicago), semanal: 0 es lo normal. */
  nfci: { id: "NFCI", start: "2023-01-01" },
  /** Valor en bolsa de las empresas no financieras (millones) y PBI (miles de millones). */
  equity: { id: "NCBEILQ027S", start: "1970-01-01" },
  gdp: { id: "GDP", start: "1970-01-01" },
} as const;

export type FedSeriesKey = keyof typeof FED_SERIES;

export const FED_THRESHOLDS = {
  /** Meta de inflación y desde dónde ya es un problema, %. */
  inflationTarget: 2,
  inflationHigh: 3,
  /** Tasa de la Fed menos inflación: desde acá frena la economía, pp. */
  restrictiveReal: 1,
  /** Tasa a 2 años contra la de la Fed: diferencia que marca expectativa, pp. */
  expectedMove: 0.35,
  /** Suba del Tesoro a 10 años en 6 meses que presiona a la bolsa, pp. */
  tenYearRise: 0.5,
  /** Regla de Sahm: desde 0,5 suele haber recesión. */
  sahmWatch: 0.3,
  sahmAlert: 0.5,
  /** Indicador Buffett: percentil desde el que está cara. */
  buffettHigh: 0.9,
  buffettWatch: 0.7,
} as const;

/** Medido el 29/12/2026 con el S&P 500 semanal desde 1977 y la tasa efectiva (DFF). */
export const FED_HISTORY_NOTE =
  "Desde 1977, un año después el S&P 500 estaba arriba 81% de las veces si la Fed venía subiendo la tasa, 82% si " +
  "estaba quieta y 75% si la venía bajando. Que baje no alcanza: muchas veces baja porque la economía ya está mal.";
