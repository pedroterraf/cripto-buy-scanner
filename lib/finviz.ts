// Solo servidor. Para las acciones de la lista usa la copia guardada (cambia una
// vez por trimestre); para cualquier otra consulta la ficha, con caché de un día.

import snapshot from "@/lib/data/finviz.json";
import { downloadFinviz, type FinvizFacts } from "@/lib/finviz-parse";

const saved = snapshot.companies as Record<string, FinvizFacts | undefined>;

export async function fetchFinviz(ticker: string): Promise<FinvizFacts> {
  const copy = saved[ticker];
  if (copy) return copy;
  try {
    return await downloadFinviz(ticker, { next: { revalidate: 24 * 60 * 60 } });
  } catch {
    // Sin este dato el criterio queda "sin dato"; el resto se puede medir igual.
    return { institutional: null, debtToEquity: null };
  }
}
