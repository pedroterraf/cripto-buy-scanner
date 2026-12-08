// Valuación y rubro de cada token. El rubro sirve para ubicar el token rápido
// cuando sale una noticia o una tendencia de sector.

export type ValuationGroup = "red" | "app";

export interface ProjectMeta {
  /** Rubro corto para la etiqueta. */
  sector: string;
  /** Redes (L1/L2) y apps se comparan entre ellas: sus múltiplos no se parecen. */
  group: ValuationGroup;
  /** id de CoinGecko para el market cap. */
  gecko: string;
  /** slug de DefiLlama para el revenue; null si DefiLlama no lo mide. */
  llama: string | null;
}

export const PROJECT_META: Record<string, ProjectMeta> = {
  ADA: { sector: "L1", group: "red", gecko: "cardano", llama: "cardano" },
  RAY: { sector: "DEX", group: "app", gecko: "raydium", llama: "raydium" },
  ARB: { sector: "L2", group: "red", gecko: "arbitrum", llama: "arbitrum" },
  TAO: { sector: "IA", group: "red", gecko: "bittensor", llama: null },
  HBAR: { sector: "L1", group: "red", gecko: "hedera-hashgraph", llama: "hedera" },
  ASTER: { sector: "Perps", group: "app", gecko: "aster-2", llama: null },
  AAVE: { sector: "Lending", group: "app", gecko: "aave", llama: "aave" },
  ONDO: { sector: "RWA", group: "app", gecko: "ondo-finance", llama: "ondo-finance" },
  UNI: { sector: "DEX", group: "app", gecko: "uniswap", llama: "uniswap" },
  ENA: { sector: "Stablecoin", group: "app", gecko: "ethena", llama: "ethena" },
  JUP: { sector: "DEX", group: "app", gecko: "jupiter-exchange-solana", llama: "jupiter" },
  AVAX: { sector: "L1", group: "red", gecko: "avalanche-2", llama: "avalanche" },
  LINK: { sector: "Oráculo", group: "app", gecko: "chainlink", llama: "chainlink" },
  RON: { sector: "Gaming", group: "red", gecko: "ronin", llama: "ronin" },
  LINEA: { sector: "L2", group: "red", gecko: "linea", llama: "linea" },
  AR: { sector: "Storage", group: "red", gecko: "arweave", llama: null },
  APT: { sector: "L1", group: "red", gecko: "aptos", llama: "aptos" },
  LDO: { sector: "Liquid staking", group: "app", gecko: "lido-dao", llama: "lido" },
  HYPE: { sector: "Perps", group: "app", gecko: "hyperliquid", llama: "hyperliquid" },
  SKY: { sector: "Stablecoin", group: "app", gecko: "sky", llama: "sky" },
  PENDLE: { sector: "Yield", group: "app", gecko: "pendle", llama: "pendle" },
  CRV: { sector: "DEX", group: "app", gecko: "curve-dao-token", llama: "curve-finance" },
  RENDER: { sector: "DePIN", group: "app", gecko: "render-token", llama: "render-network-bme" },
  NEAR: { sector: "L1", group: "red", gecko: "near", llama: "near" },
};

export const GROUP_LABEL: Record<ValuationGroup, string> = {
  red: "redes",
  app: "apps",
};

export const COINGECKO_MARKETS_URL = "https://api.coingecko.com/api/v3/coins/markets";
export const LLAMA_FEES_SUMMARY_URL = "https://api.llama.fi/summary/fees/";

/** El market cap se mueve con el precio: se pide en cada escaneo (1 min de caché). */
export const MCAP_REVALIDATE_SECONDS = 60;
/** El revenue es diario: 6 h de caché alcanza. */
export const REVENUE_REVALIDATE_SECONDS = 6 * 60 * 60;

/** Debajo de esto (millones de USD al año) el revenue no da un múltiplo con sentido. */
export const MIN_REVENUE_M = 0.5;

/**
 * Veredicto según cuánto se aparta el P/S de la mediana de su grupo.
 * `upTo` es el tope (en fracción: −0,5 = 50 % por debajo) de cada tramo.
 */
export const VALUATION_BANDS = [
  { upTo: -0.5, key: "muy-barato", label: "Muy barato" },
  { upTo: -0.2, key: "barato", label: "Barato" },
  { upTo: 0.25, key: "en-linea", label: "En línea" },
  { upTo: 1, key: "caro", label: "Caro" },
  { upTo: Infinity, key: "muy-caro", label: "Muy caro" },
] as const;

export type ValuationBand = (typeof VALUATION_BANDS)[number]["key"];
