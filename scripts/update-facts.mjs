// Actualiza lib/data/sec-facts.json: los balances resumidos de la lista, para
// cuando la SEC no atiende al servidor. Uso: npm run update:facts

import { readFile, writeFile } from "node:fs/promises";
import { cikOf, downloadFacts, secJson, TICKERS_URL } from "../lib/sec-facts.ts";
import { WATCHLIST } from "../lib/stocks-config.ts";

const FILE = new URL("../lib/data/sec-facts.json", import.meta.url);
const before = await readFile(FILE, "utf8").then(JSON.parse, () => ({ companies: {} }));
const list = await secJson(TICKERS_URL);
const queue = [...WATCHLIST];
const companies = {};
const failed = [];

async function worker() {
  for (let ticker = queue.shift(); ticker; ticker = queue.shift()) {
    try {
      companies[ticker] = await downloadFacts(cikOf(list, ticker));
    } catch (error) {
      failed.push(ticker + ": " + error.message);
      // Mejor el balance anterior que perder la acción.
      if (before.companies[ticker]) companies[ticker] = before.companies[ticker];
    }
  }
}

await Promise.all(Array.from({ length: 8 }, worker));
const sorted = Object.fromEntries(WATCHLIST.filter((t) => companies[t]).map((t) => [t, companies[t]]));
await writeFile(FILE, JSON.stringify({ generatedAt: new Date().toISOString(), companies: sorted }, null, 1) + "\n");
console.log(Object.keys(sorted).length + " de " + WATCHLIST.length + " empresas guardadas.");
if (failed.length) {
  console.error("Fallaron:\n" + failed.join("\n"));
  process.exitCode = 1;
}
