// Actualiza lo que cambia una vez por trimestre: los balances resumidos de la
// lista (para cuando la SEC no atiende al servidor) y los datos de Finviz.
// Uso: npm run update:facts

import { readFile, writeFile } from "node:fs/promises";
import { downloadFinviz } from "../lib/finviz-parse.ts";
import { cikOf, downloadFacts, secJson, TICKERS_URL } from "../lib/sec-facts.ts";
import { WATCHLIST } from "../lib/stocks-config.ts";

const failed = [];

async function update(name, workers, download) {
  const file = new URL("../lib/data/" + name, import.meta.url);
  const before = await readFile(file, "utf8").then(JSON.parse, () => ({ companies: {} }));
  const queue = [...WATCHLIST];
  const companies = {};
  const worker = async () => {
    for (let ticker = queue.shift(); ticker; ticker = queue.shift()) {
      // Sin apuro: la SEC corta si se le pide más de 10 veces por segundo.
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        companies[ticker] = await download(ticker);
      } catch (error) {
        failed.push(name + " " + ticker + ": " + error.message);
        // Mejor el dato anterior que perder la acción.
        if (before.companies[ticker]) companies[ticker] = before.companies[ticker];
      }
    }
  };
  await Promise.all(Array.from({ length: workers }, worker));
  const sorted = Object.fromEntries(WATCHLIST.filter((t) => companies[t]).map((t) => [t, companies[t]]));
  await writeFile(file, JSON.stringify({ generatedAt: new Date().toISOString(), companies: sorted }, null, 1) + "\n");
  console.log(name + ": " + Object.keys(sorted).length + " de " + WATCHLIST.length + " empresas.");
}

const list = await secJson(TICKERS_URL);
await Promise.all([
  update("sec-facts.json", 3, (ticker) => downloadFacts(cikOf(list, ticker))),
  update("finviz.json", 1, downloadFinviz),
]);
if (failed.length) {
  console.error("Fallaron:\n" + failed.join("\n"));
  process.exitCode = 1;
}
