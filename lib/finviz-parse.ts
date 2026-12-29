// Participación institucional y deuda/patrimonio, de la ficha pública de Finviz
// (la misma que se usa en la clase). No importa nada: scripts/update-facts.mjs
// lo corre directo con Node.

export interface FinvizFacts {
  /** % de las acciones en manos de fondos e instituciones. */
  institutional: number | null;
  debtToEquity: number | null;
  /** Acciones equivalentes a la que cotiza en EE.UU.: capitalización ÷ precio. */
  shares?: number | null;
  /** Dividendos por acción de los últimos 12 meses, extraordinarios incluidos. */
  dividends?: number | null;
}

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; stock-fundamentals-viewer)" };

const UNITS: Record<string, number | undefined> = { M: 1e6, B: 1e9, T: 1e12 };

function readCell(html: string, label: string): number | null {
  const start = html.indexOf(">" + label + "<");
  if (start < 0) return null;
  const cell = /<b>(.*?)<\/b>/.exec(html.slice(start, start + 500));
  const text = (cell?.[1] ?? "").replace(/<[^>]*>|,/g, "").trim();
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value * (UNITS[text.slice(-1)] ?? 1) : null;
}

/** Finviz reparte a los fondos entre las clases de acción: hay que sumarlas. */
const OTHER_CLASS: Record<string, string | undefined> = { GOOGL: "GOOG", GOOG: "GOOGL" };

export async function downloadFinviz(ticker: string, init: RequestInit = {}): Promise<FinvizFacts> {
  const facts = await downloadPage(ticker, init);
  const other = OTHER_CLASS[ticker];
  if (!other || facts.institutional == null) return facts;
  const rest = (await downloadPage(other, init)).institutional ?? 0;
  return { ...facts, institutional: Math.round((facts.institutional + rest) * 100) / 100 };
}

async function downloadHtml(ticker: string, init: RequestInit): Promise<string> {
  const response = await fetch("https://finviz.com/stock?t=" + encodeURIComponent(ticker), {
    ...init,
    headers: HEADERS,
  });
  if (!response.ok) throw new Error("Finviz " + response.status);
  return response.text();
}

const ENTITIES: Record<string, string | undefined> = { amp: "&", quot: '"', "#39": "'", "#x27": "'", lt: "<", gt: ">" };

/** Qué hace la empresa, en inglés. */
export async function downloadDescription(ticker: string, init: RequestInit = {}): Promise<string | null> {
  const bio = /quote_profile-bio">([\s\S]*?)<\/div>/.exec(await downloadHtml(ticker, init))?.[1];
  const text = bio
    ?.replace(/<[^>]*>/g, "")
    .replace(/&(#?\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole)
    .trim();
  return text || null;
}

async function downloadPage(ticker: string, init: RequestInit): Promise<FinvizFacts> {
  const html = await downloadHtml(ticker, init);
  if (!html.includes(">Inst Own<")) throw new Error("Finviz: la ficha cambió de formato");
  const cap = readCell(html, "Market Cap");
  const price = readCell(html, "Price");
  return {
    institutional: readCell(html, "Inst Own"),
    debtToEquity: readCell(html, "Debt/Eq"),
    shares: cap && price ? cap / price : null,
    dividends: readCell(html, "Dividend TTM"),
  };
}
