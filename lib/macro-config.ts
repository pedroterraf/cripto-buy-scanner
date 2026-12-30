// Config de la pestaña Macro (sección Acciones): etapa, precio y qué hacer.

import type { ActionKey, StageView, ValuationKey } from "@/lib/macro-types";

/** Series de FRED en su unidad original, con toda la historia para comparar. */
export const MACRO_SERIES = {
  /** Valor en bolsa de las empresas no financieras (millones) y PBI (miles de millones). */
  equity: { id: "NCBEILQ027S", start: "1950-01-01" },
  gdp: { id: "GDP", start: "1950-01-01" },
  /** Ganancia anual después de impuestos de esas mismas empresas (miles de millones). */
  profits: { id: "NFCPATAX", start: "1950-01-01" },
  /** Tesoro a 10 años y a 3 meses, promedio mensual, %. */
  ust10: { id: "GS10", start: "2020-01-01" },
  bill3m: { id: "TB3MS", start: "2020-01-01" },
  /** Regla de Sahm, pp, mensual. */
  sahm: { id: "SAHMREALTIME", start: "2020-01-01" },
} as const;

export type MacroSeriesKey = keyof typeof MACRO_SERIES;

export const MACRO_RULES = {
  /** Sahm: desde acá hay señal de recesión, y desde acá el empleo afloja. */
  sahmRecession: 0.5,
  sahmCooling: 0.3,
  /** Una curva invertida cuenta como aviso durante estos meses. */
  curveMonths: 12,
  /** Tras una señal de recesión, estos meses son recuperación. */
  recoveryMonths: 24,
  /** Percentil de precio contra su propia historia. */
  cheap: 0.3,
  high: 0.7,
  veryHigh: 0.9,
  /** Caída desde el máximo que alcanza para acumular. */
  bigDrop: -0.2,
} as const;

export const STAGES: { key: StageView; label: string; blurb: string }[] = [
  { key: "recuperacion", label: "Recuperación", blurb: "Lo peor quedó atrás hace menos de dos años y la economía se está rearmando." },
  { key: "expansion", label: "Expansión", blurb: "El empleo está firme y no aparecen los avisos típicos de recesión." },
  { key: "expansion-madura", label: "Expansión madura", blurb: "La economía sigue firme, pero con inflación alta y la Fed subiendo la tasa para frenarla. Puede durar años; las subas tardan en sentirse." },
  { key: "enfriamiento", label: "Enfriamiento", blurb: "Hay avisos: la curva de tasas estuvo invertida o el desempleo empezó a subir." },
  { key: "recesion", label: "Señal de recesión", blurb: "El desempleo ya subió lo que suele subir en una recesión. Puede ser falsa alarma, como en 2024." },
];

export const VALUATIONS: Record<ValuationKey, { label: string; blurb: string }> = {
  barato: { label: "Infravaluada", blurb: "Más barata que la mayor parte de su historia." },
  normal: { label: "Precio normal", blurb: "Ni cara ni barata contra su historia." },
  caro: { label: "Cara", blurb: "Más cara que lo habitual, sin llegar al extremo." },
  "muy-caro": { label: "Sobrevaluada", blurb: "Entre lo más caro de su historia." },
};

/**
 * `history`: qué pasó con el S&P 500 en las semanas en que la regla decía esto.
 * Medido el 30/12/2026, 1970–2026, usando solo datos ya publicados en cada fecha.
 */
export const ACTIONS: {
  key: ActionKey;
  label: string;
  when: string;
  how: string;
  history: { episodes: number; up1y: number; up3y: number; bad1y: number };
}[] = [
  {
    key: "acumular",
    label: "Acumular fuerte",
    when: "La bolsa cayó 20% o más desde su máximo, o está infravaluada.",
    how: "Es cuando más conviene poner plata nueva. Igual en partes, porque puede seguir cayendo.",
    history: { episodes: 8, up1y: 77, up3y: 95, bad1y: -12 },
  },
  {
    key: "normal",
    label: "Comprar normal",
    when: "El precio no está en el extremo y la economía no avisa problemas.",
    how: "Seguir con las compras de siempre, sin apurarse ni frenarse.",
    history: { episodes: 8, up1y: 79, up3y: 82, bad1y: -8 },
  },
  {
    key: "de-a-poco",
    label: "Comprar de a poco",
    when: "La bolsa está sobrevaluada, o la economía se enfría, o el contexto está en contra.",
    how: "Dividir la plata en partes iguales y entrar mes a mes, con algo guardado por si corrige.",
    history: { episodes: 14, up1y: 69, up3y: 72, bad1y: -19 },
  },
  {
    key: "esperar",
    label: "Esperar una corrección",
    when: "Está sobrevaluada y además la economía se enfría o da señal de recesión.",
    how: "Guardar la plata nueva para los precios de más abajo. No es una señal para vender lo que ya tenés.",
    history: { episodes: 3, up1y: 83, up3y: 71, bad1y: -15 },
  },
];

/** Expansión madura contra el resto. Misma medición: 95, 935 y 2.883 semanas. */
export const MATURE_HISTORY: { label: string; up1y: number; typical: number; bad1y: number }[] = [
  { label: "Expansión madura", up1y: 89, typical: 16, bad1y: -9 },
  { label: "Resto de las expansiones", up1y: 83, typical: 14, bad1y: -6 },
  { label: "Cualquier momento", up1y: 76, typical: 11, bad1y: -13 },
];

export const MATURE_NOTE =
  "Son pocos casos: antes de ahora hubo 3 momentos y casi todo sale de 1987–1989. Ahí pesó el precio: quien entró entre junio y " +
  "septiembre de 1987, con la bolsa cara, perdía un año después; quien entró tras el crash de octubre, ganaba. Por eso esta etapa " +
  "no cambia la indicación de compra.";

/** Misma medición: semanas con la bolsa sobrevaluada (percentil 90 o más). */
export const WAITING_NOTE =
  "Esperar no es gratis. Con la bolsa así de cara, bajó 10% o más desde ese precio dentro de los 3 años siguientes en 52% de las semanas " +
  "medidas; en el resto, quien esperó esa baja se quedó afuera.";

export const WAIT_LIMIT_NOTE =
  "“Esperar” es la indicación con menos respaldo: solo apareció en 3 momentos y al año la bolsa estaba arriba 83% de las veces. " +
  "La más firme es “Acumular fuerte”: a 3 años, arriba 95%.";

export const MACRO_DISCLAIMER =
  "Los límites se eligieron mirando esta misma historia, así que en el futuro pueden funcionar peor. Son pocos momentos distintos y no " +
  "incluyen dividendos. Los datos viejos ya están corregidos: en su momento podían verse distinto. No es asesoramiento financiero.";
