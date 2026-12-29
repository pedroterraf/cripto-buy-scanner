// Config de la sección Índices: qué se mira y con qué umbrales.

export interface IndexConfig {
  /** ETF con el que se compra el índice. */
  etf: string;
  name: string;
  /** Símbolo de Yahoo con más historia; si falta se usa el propio ETF. */
  history?: string;
  about: string;
}

export const INDICES: IndexConfig[] = [
  { etf: "SPY", name: "S&P 500", history: "^GSPC", about: "Las 500 empresas más grandes de EE.UU. Es la referencia de todo el mercado." },
  { etf: "QQQ", name: "Nasdaq 100", history: "^NDX", about: "Las 100 más grandes del Nasdaq, sin bancos. Mucha tecnología: sube y cae más que el S&P 500." },
  { etf: "DIA", name: "Dow Jones", history: "^DJI", about: "30 empresas históricas de EE.UU. Pocas y más tradicionales." },
  { etf: "RSP", name: "S&P 500 parejo", about: "Las mismas 500 empresas, todas con el mismo peso: no depende de las gigantes." },
  { etf: "IWM", name: "Russell 2000", history: "^RUT", about: "2.000 empresas chicas de EE.UU. Sufren más cuando el crédito está caro." },
  { etf: "VT", name: "Mundo entero", about: "Miles de empresas de países desarrollados y emergentes. Lo más diversificado de la lista." },
  { etf: "EFA", name: "Desarrollados sin EE.UU.", about: "Europa, Japón, Australia y otros países desarrollados." },
  { etf: "VGK", name: "Europa", about: "Empresas grandes de Reino Unido, Francia, Suiza, Alemania y el resto de Europa." },
  { etf: "EWJ", name: "Japón", about: "Empresas grandes y medianas de Japón." },
  { etf: "EEM", name: "Emergentes", about: "China, Taiwán, India, Corea, Brasil y otros emergentes." },
  { etf: "INDA", name: "India", about: "Empresas grandes y medianas de India." },
  { etf: "FXI", name: "China", about: "Unas 50 empresas grandes chinas que cotizan en Hong Kong." },
  { etf: "EWZ", name: "Brasil", about: "Empresas grandes y medianas de Brasil: mucho banco, petróleo y minería." },
  { etf: "ARGT", name: "Argentina", about: "Empresas argentinas o con negocio fuerte en Argentina. Pocas, y Mercado Libre pesa mucho." },
];

export const INDEX_RULES = {
  /** Promedio de 40 semanas: el equivalente semanal de la media de 200 días. */
  averageWeeks: 40,
  yearWeeks: 52,
  /** Caída desde el máximo que se considera una oferta. */
  bigDrop: -0.2,
  /** Índice firme: subió a 12 meses al menos este % de las veces, con esta historia mínima. */
  solidWinRate: 0.7,
  solidYears: 15,
  /** Semanas mínimas parecidas a la de hoy para mostrar su estadística. */
  minWeeks: 52,
  /** Dos semanas parecidas separadas por más que esto son momentos distintos. */
  episodeGapWeeks: 26,
} as const;

export const INDEX_DISCLAIMER =
  "Lo que pasó antes no asegura lo que viene. Las estadísticas son del precio, sin dividendos, y las semanas " +
  "seguidas se parecen entre sí: valen más los momentos distintos que la cantidad de semanas. No es asesoramiento financiero.";
