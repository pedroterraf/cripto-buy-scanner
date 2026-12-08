// Ciclo de halving de BTC. Los anclajes de ciclos cerrados son históricos y no
// cambian; el ciclo en curso se lee del precio de Binance y el próximo halving
// se estima con la altura de bloque.

export const MEMPOOL_TIP_HEIGHT_URL = "https://mempool.space/api/blocks/tip/height";

/** El halving pasa cada 210.000 bloques. */
export const HALVING_INTERVAL_BLOCKS = 210_000;
/** Minutos por bloque: la dificultad corrige hacia 10, así que a largo plazo es lo que vale. */
export const BLOCK_MINUTES = 10;
/** Si mempool.space no responde, el halving de abril 2028 según el ritmo nominal. */
export const NEXT_HALVING_FALLBACK = "2028-04-15";

/**
 * Un ciclo cerrado, fechas en UTC. Los precios son de referencia (máximos y
 * mínimos semanales del mercado spot); el modelo usa sobre todo las fechas.
 */
export interface PastCycle {
  halving: string;
  /** Piso del bear anterior, del que arranca la acumulación. */
  prevBottom: { date: string; price: number };
  /** Arranque del rally pre-halving. */
  rallyStart: string;
  /** Máximo antes del halving: de ahí sale el retroceso. */
  preHigh: { date: string; price: number };
  /** Ruptura del máximo histórico anterior: empieza el parabólico. */
  breakout: string;
  top: { date: string; price: number };
  /** Piso del bear siguiente. */
  bottom: { date: string; price: number };
}

/** Los tres ciclos cerrados con datos confiables. El de 2012 era otro mercado y queda afuera. */
export const PAST_CYCLES: PastCycle[] = [
  {
    halving: "2016-07-09",
    prevBottom: { date: "2015-01-14", price: 152 },
    rallyStart: "2016-05-10",
    preHigh: { date: "2016-06-16", price: 780 },
    breakout: "2017-02-23",
    top: { date: "2017-12-17", price: 19_783 },
    bottom: { date: "2018-12-15", price: 3_122 },
  },
  {
    halving: "2020-05-11",
    prevBottom: { date: "2018-12-15", price: 3_122 },
    rallyStart: "2019-12-18",
    preHigh: { date: "2020-02-13", price: 10_500 },
    breakout: "2020-12-16",
    top: { date: "2021-11-10", price: 69_000 },
    bottom: { date: "2022-11-21", price: 15_476 },
  },
  {
    halving: "2024-04-20",
    prevBottom: { date: "2022-11-21", price: 15_476 },
    rallyStart: "2023-10-16",
    preHigh: { date: "2024-03-14", price: 73_800 },
    breakout: "2024-11-06",
    top: { date: "2025-10-06", price: 126_199 },
    // El piso de este bear se lee del precio (ver lib/cycle.ts).
    bottom: { date: "", price: 0 },
  },
];

/** El ciclo en curso: su techo y su halving ya pasaron. */
export const CURRENT_HALVING = "2024-04-20";

/**
 * El piso se da por confirmado cuando pasaron estas semanas sin un mínimo
 * nuevo y el precio rebotó este % desde ahí.
 */
export const BOTTOM_CONFIRM_WEEKS = 12;
export const BOTTOM_CONFIRM_BOUNCE = 0.4;

/**
 * Caídas del techo al piso: −84 % (2018) y −78 % (2022). Cada bear cae menos;
 * siguiendo esa línea el próximo ronda −70 %. Rango: de la extrapolación a la
 * última caída.
 */
export const BEAR_DRAWDOWN_RANGE = { shallow: 0.7, deep: 0.78 } as const;

/**
 * Techo contra el techo anterior: 3,5× (2021) y 1,8× (2025). Sigue achicándose;
 * rango del próximo: de 1,3× a la última (1,8×). Extrapolación débil.
 */
export const TOP_MULTIPLE_RANGE = { low: 1.3, high: 1.8 } as const;

export type CyclePhaseKey =
  | "acumulacion"
  | "rally"
  | "retroceso"
  | "reacumulacion"
  | "parabolico"
  | "bear";

export const CYCLE_PHASES: Record<
  CyclePhaseKey,
  { label: string; short: string; color: string; hint: string }
> = {
  acumulacion: {
    label: "Período pre-halving",
    short: "Acumulación",
    color: "#d4b46a",
    hint: "Después del piso: precio de lateral a alcista, poco ruido. Históricamente la mejor zona para comprar escalonado.",
  },
  rally: {
    label: "Rally pre-halving",
    short: "Rally",
    color: "#7ec8e3",
    hint: "El mercado se adelanta al halving. Se compra lo que no se llenó en acumulación, sin perseguir.",
  },
  retroceso: {
    label: "Retroceso pre-halving",
    short: "Retroceso",
    color: "#c45c4a",
    hint: "Corrección alrededor del halving (−20 % a −60 % en ciclos anteriores). Última compra barata antes del bull.",
  },
  reacumulacion: {
    label: "Resistencia post-halving",
    short: "Re-acum.",
    color: "#9aa3b5",
    hint: "Meses de lateral bajo el máximo anterior. Aburre y saca a muchos; el bull todavía no empezó.",
  },
  parabolico: {
    label: "Parabólico post-halving",
    short: "Parabólico",
    color: "#5fbf8f",
    hint: "Rompe el máximo histórico y empieza el bull. Las altcoins suelen correr en la segunda mitad. Acá se vende por tramos.",
  },
  bear: {
    label: "Bear market",
    short: "Bear",
    color: "#ec407a",
    hint: "Del techo al piso, ~1 año. No se compra apurado: se espera la ventana de piso.",
  },
};

// --- Historia medida con datos (servidor: /api/ciclo) ---

/** Precio diario y MVRV de BTC desde 2010 (Coin Metrics, API comunitaria, sin clave). */
export const COINMETRICS_BTC_URL =
  "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics" +
  "?assets=btc&metrics=PriceUSD,CapMVRVCur&frequency=1d&page_size=10000&start_time=2010-07-18";
/** Índice de miedo y codicia diario desde 2018 (alternative.me). */
export const FEAR_GREED_URL = "https://api.alternative.me/fng/?limit=0&format=json";
/** Coin Metrics publica una vez por día: 6 h de caché alcanzan. */
export const CYCLE_HISTORY_REVALIDATE_SECONDS = 6 * 60 * 60;
/** El índice de miedo se actualiza una vez por día. */
export const FEAR_GREED_REVALIDATE_SECONDS = 60 * 60;

/** Halvings ya ocurridos (alturas 210k, 420k, 630k y 840k). */
export const HALVING_DATES = ["2012-11-28", "2016-07-09", "2020-05-11", "2024-04-20"];
/**
 * Las fases se proyectan con los ciclos desde este halving: el de 2012 era un
 * mercado chico y suma solo a la duración del bear.
 */
export const MODEL_FROM_HALVING = "2016-07-09";
/** El techo se busca hasta estos días después del halving (todos cayeron antes de 600). */
export const TOP_SEARCH_DAYS = 750;
/** Máximo pre-halving: el mayor cierre de los 180 días previos al halving. */
export const PRE_HIGH_DAYS = 180;
/** Arranque del rally: el menor cierre de los 240 días previos al halving, hasta el máximo pre. */
export const RALLY_LOOKBACK_DAYS = 240;

/** MVRV (market cap / capitalización realizada): debajo de 1 fue piso en todos los ciclos. */
export const MVRV_BUY_BELOW = 1;
/** Zona de techo: desde este % del MVRV del último techo. */
export const MVRV_SELL_SHARE = 0.85;
/** Miedo y codicia: promedio de 7 días. */
export const FEAR_GREED_BUY_AT = 20;
export const FEAR_GREED_SELL_AT = 80;
/** Las curvas chicas arrancan donde empieza el índice de miedo. */
export const CYCLE_SPARK_START = "2018-02-01";
