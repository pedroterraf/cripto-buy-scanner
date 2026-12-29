// Actualiza las copias que se usan cuando la SEC o Finviz no atienden al servidor.
// Uso: npm run update:facts             → las acciones de la lista
//      npm run update:facts -- AXP JPM  → solo esas
//      npm run update:facts -- --todas  → también el resto de las guardadas (unos 15 min)

import { readFile, writeFile } from "node:fs/promises";
import { downloadFinviz } from "../lib/finviz-parse.ts";
import { cikOf, downloadFacts, secJson, TICKERS_URL } from "../lib/sec-facts.ts";
import { WATCHLIST } from "../lib/stocks-config.ts";

const failed = [];
const everything = process.argv.includes("--todas");
const only = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));

async function update(name, workers, download) {
  const file = new URL("../lib/data/" + name, import.meta.url);
  const before = await readFile(file, "utf8").then(JSON.parse, () => ({ companies: {} }));
  const others = Object.keys(before.companies).filter((ticker) => !WATCHLIST.includes(ticker));
  const queue = only.length ? [...only] : everything ? [...WATCHLIST, ...others] : [...WATCHLIST];
  const total = queue.length;
  // Si una falla, mejor el dato anterior que perder la empresa.
  const companies = { ...before.companies };
  let done = 0;
  const worker = async () => {
    for (let ticker = queue.shift(); ticker; ticker = queue.shift()) {
      // Sin apuro: la SEC corta si se le pide más de 10 veces por segundo.
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        companies[ticker] = await download(ticker);
        done += 1;
      } catch (error) {
        failed.push(name + " " + ticker + ": " + error.message);
      }
    }
  };
  await Promise.all(Array.from({ length: workers }, worker));
  // Una empresa por línea: el diff muestra cuáles cambiaron.
  const lines = [...WATCHLIST, ...others]
    .filter((ticker) => companies[ticker])
    .map((ticker) => JSON.stringify(ticker) + ":" + JSON.stringify(companies[ticker]));
  const stamp = JSON.stringify(new Date().toISOString());
  await writeFile(file, '{"generatedAt":' + stamp + ',"companies":{\n' + lines.join(",\n") + "\n}}\n");
  console.log(name + ": " + done + " de " + total + " empresas al día.");
}

const list = await secJson(TICKERS_URL);
await Promise.all([
  update("sec-facts.json", 2, (ticker) => downloadFacts(cikOf(list, ticker))),
  update("finviz.json", 1, downloadFinviz),
]);
if (failed.length) {
  console.error("Fallaron:\n" + failed.join("\n"));
  process.exitCode = 1;
}
