// Etapa de la economía y precio de la bolsa. Funciones puras: el fetch vive en /api/macro.

import { addDays, atOrBefore, formatPp, lastOf, offIndicator, ratioSeries } from "@/lib/crash";
import { FED_THRESHOLDS } from "@/lib/fed-config";
import type { FedPayload } from "@/lib/fed-types";
import { formatPctLevel } from "@/lib/format";
import type { SeriesResult } from "@/lib/fred";
import { MACRO_RULES as R, type MacroSeriesKey } from "@/lib/macro-config";
import type { ActionKey, MacroPayload, PriceLevel, StageKey, StageView, ValuationKey } from "@/lib/macro-types";
import type { ContextLevel } from "@/lib/market-context";
import type { Candle, CrashIndicator, CrashStatus, RegimeRule, SeriesPoint } from "@/lib/types";

export type MacroBundle = Record<MacroSeriesKey, SeriesResult>;

/** Un múltiplo trimestral llevado al precio de hoy. */
interface Multiple {
  history: SeriesPoint[];
  now: number;
}

/** FRED publica por trimestre y tarde: se ajusta por lo que se movió el S&P 500 desde el cierre. */
function multiple(history: SeriesPoint[], sp500: SeriesPoint[], price: number): Multiple | null {
  const last = lastOf(history);
  if (!last) return null;
  const end = new Date(last.date + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + 3);
  const base = atOrBefore(sp500, end.toISOString().slice(0, 10));
  return base ? { history, now: last.value * (price / base.value) } : null;
}

function rank({ history, now }: Multiple, factor = 1): number {
  return history.filter((point) => point.value < now * factor).length / history.length;
}

function meanRank(multiples: Multiple[], factor = 1): number {
  return multiples.reduce((sum, item) => sum + rank(item, factor), 0) / multiples.length;
}

function valuationKey(percentile: number): ValuationKey {
  if (percentile < R.cheap) return "barato";
  if (percentile < R.high) return "normal";
  return percentile < R.veryHigh ? "caro" : "muy-caro";
}

/** Cuánto tendría que bajar el precio para que el percentil quede debajo de `limit`. */
function dropTo(multiples: Multiple[], limit: number): number | null {
  for (let step = 0; step <= 90; step += 1) {
    if (meanRank(multiples, 1 - step / 100) < limit) return -step / 100;
  }
  return null;
}

function readStage(bundle: MacroBundle): MacroPayload["stage"] {
  const sahm = lastOf(bundle.sahm.points);
  const curve = bundle.ust10.points.flatMap((point) => {
    const bill = bundle.bill3m.points.find((item) => item.date === point.date);
    return bill ? [{ date: point.date, value: point.value - bill.value }] : [];
  });
  const slope = lastOf(curve);
  if (!sahm || !slope) return null;

  const inverted = curve.slice(-R.curveMonths).some((point) => point.value < 0);
  const recent = bundle.sahm.points.slice(-R.recoveryMonths).some((point) => point.value >= R.sahmRecession);
  const key: StageKey =
    sahm.value >= R.sahmRecession
      ? "recesion"
      : sahm.value >= R.sahmCooling || inverted
        ? "enfriamiento"
        : recent
          ? "recuperacion"
          : "expansion";
  return {
    key,
    signals: [
      { label: "El desempleo no avisa recesión", met: sahm.value < R.sahmCooling, detail: "Sahm " + formatPp(sahm.value) },
      { label: "La curva no se invirtió en el último año", met: !inverted, detail: "hoy " + formatPp(slope.value) },
      { label: "Sin señal de recesión en 2 años", met: !recent, detail: recent ? "hubo señal" : "ninguna" },
    ],
  };
}

function priceCard(
  base: Pick<CrashIndicator, "key" | "label" | "source">,
  item: Multiple | null,
  error: string,
  format: (value: number) => string,
  note: string,
): CrashIndicator {
  const full = { ...base, inverted: true };
  const last = item ? lastOf(item.history) : null;
  if (!item || !last) return offIndicator(full, error);
  const share = rank(item);
  const read: Record<ValuationKey, [CrashStatus, string]> = {
    barato: ["margen", "Barata"],
    normal: ["margen", "Normal"],
    caro: ["vigilar", "Cara"],
    "muy-caro": ["alerta", "Muy cara"],
  };
  const [status, statusLabel] = read[valuationKey(share)];
  return {
    ...full,
    value: format(item.now),
    date: last.date,
    status,
    statusLabel,
    note: note + " Más cara que en " + formatPctLevel(share * 100, 0) + " de los trimestres desde " + item.history[0].date.slice(0, 4) + ".",
    history: null,
    spark: item.history.slice(-80),
    manual: false,
    error: null,
  };
}

function bondCard(pe: Multiple | null, ust10: SeriesResult): CrashIndicator {
  const base = { key: "bond", label: "Acciones contra bonos", source: "FRED · NFCPATAX / NCBEILQ027S y GS10", inverted: false };
  const bond = lastOf(ust10.points);
  if (!pe || !bond) return offIndicator(base, ust10.error ?? "Sin observaciones");
  const yieldNow = 100 / pe.now;
  const worse = yieldNow < bond.value;
  return {
    ...base,
    value: formatPp(yieldNow - bond.value),
    date: bond.date,
    status: worse ? "vigilar" : "margen",
    statusLabel: worse ? "Gana el bono" : "Ganan las acciones",
    note:
      "Las empresas ganan " + formatPctLevel(yieldNow, 1) + " de lo que valen y el Tesoro a 10 años paga " +
      formatPctLevel(bond.value, 1) + ". Es para comparar: no entra en la nota.",
    history: null,
    spark: [],
    manual: false,
    error: null,
  };
}

export function buildMacroPayload(bundle: MacroBundle, candles: Candle[], price: number, now = new Date()): MacroPayload {
  const sp500 = candles.map((candle) => ({ date: candle.time, value: candle.close }));
  const today = now.toISOString().slice(0, 10);
  // La vela de la semana en curso se reemplaza por el precio de hoy.
  const closed = sp500.filter((point) => point.date <= addDays(today, -7));
  const max = closed.reduce((top, point) => Math.max(top, point.value), price);

  // Millones sobre miles de millones: /1000, y ×100 para dejar el primero en %.
  const buffett = multiple(ratioSeries(bundle.equity.points, bundle.gdp.points, 0.1), sp500, price);
  const pe = multiple(ratioSeries(bundle.equity.points, bundle.profits.points, 0.001), sp500, price);
  const multiples = buffett && pe ? [buffett, pe] : null;
  const percentile = multiples ? meanRank(multiples) : null;

  const levels: PriceLevel[] = [];
  const add = (label: string, change: number | null) => {
    if (change != null && change < 0) levels.push({ label, change, price: price * (1 + change) });
  };
  add("Corrección: 10% bajo el máximo", (max * 0.9) / price - 1);
  add("Gran caída: 20% bajo el máximo", (max * (1 + R.bigDrop)) / price - 1);
  if (multiples) {
    add("Deja de estar sobrevaluada", dropTo(multiples, R.veryHigh));
    add("Vuelve a un precio normal", dropTo(multiples, R.high));
    add("Queda infravaluada", dropTo(multiples, R.cheap));
  }
  levels.sort((a, b) => b.price - a.price);

  const failure = [bundle.equity, bundle.gdp, bundle.profits].find((item) => item.error)?.error ?? "Sin observaciones";
  return {
    generatedAt: now.toISOString(),
    stage: readStage(bundle),
    valuation: percentile == null ? null : { key: valuationKey(percentile), percentile },
    indicators: [
      priceCard(
        { key: "buffett", label: "Bolsa contra la economía", source: "FRED · NCBEILQ027S / GDP, llevado al precio de hoy" },
        buffett, failure, (value) => formatPctLevel(value, 0),
        "El indicador Buffett: lo que vale la bolsa de EE.UU. contra lo que produce el país en un año.",
      ),
      priceCard(
        { key: "pe", label: "Precio contra ganancias", source: "FRED · NCBEILQ027S / NFCPATAX, llevado al precio de hoy" },
        pe, failure, (value) => value.toLocaleString("es-AR", { maximumFractionDigits: 1 }) + " años",
        "Cuántos años de ganancias actuales cuesta comprar todas las empresas. Incluye las que no cotizan, así que no coincide con el PER del S&P 500.",
      ),
      bondCard(pe, bundle.ust10),
    ],
    market: { price, drawdown: price / max - 1, levels },
    failed: Object.values(bundle).filter((series) => series.error).map((series) => series.id),
  };
}

/**
 * Separa la expansión madura: inflación alta y la Fed subiendo. Solo describe el
 * momento; no entra en `actionOf` porque la historia da muy pocos casos (MATURE_HISTORY).
 */
export function stageView(
  stage: NonNullable<MacroPayload["stage"]>,
  fed: FedPayload | null,
): { key: StageView; signals: RegimeRule[] } {
  const { corePce = null, rate6m = null } = fed?.reads ?? {};
  const hot = corePce == null ? null : corePce >= FED_THRESHOLDS.inflationHigh;
  const hiking = rate6m == null ? null : rate6m > 0;
  return {
    key: stage.key === "expansion" && hot && hiking ? "expansion-madura" : stage.key,
    signals: [
      ...stage.signals,
      {
        label: "La inflación no está alta",
        met: hot == null ? null : !hot,
        detail: corePce == null ? "sin dato" : "núcleo " + formatPctLevel(corePce, 1),
      },
      {
        label: "La Fed no está subiendo la tasa",
        met: hiking == null ? null : !hiking,
        detail: rate6m == null ? "sin dato" : formatPp(rate6m) + " en 6 meses",
      },
    ],
  };
}

export interface MacroAction {
  key: ActionKey;
  why: string;
}

/** La regla. El contexto en contra frena "normal", pero nunca mejora la indicación. */
export function actionOf(macro: MacroPayload, context: ContextLevel): MacroAction | null {
  const { stage, valuation, market } = macro;
  if (market.drawdown <= R.bigDrop) {
    return { key: "acumular", why: "El S&P 500 está 20% o más bajo su máximo: históricamente, las mejores entradas." };
  }
  if (!stage || !valuation) return null;
  if (valuation.key === "barato") {
    return { key: "acumular", why: "La bolsa está más barata que la mayor parte de su historia." };
  }
  const weak = stage.key === "enfriamiento" || stage.key === "recesion";
  if (valuation.key === "muy-caro") {
    return weak
      ? { key: "esperar", why: "Está sobrevaluada y la economía ya da avisos: hay poco margen si algo sale mal." }
      : { key: "de-a-poco", why: "La economía acompaña, pero la bolsa está sobrevaluada: conviene no poner todo junto." };
  }
  if (stage.key === "enfriamiento") {
    return { key: "de-a-poco", why: "El precio no está en el extremo, pero la economía se está enfriando." };
  }
  if (context === "adverso") {
    return { key: "de-a-poco", why: "El precio no está en el extremo, pero la mayoría de las señales del contexto está en contra." };
  }
  return { key: "normal", why: "El precio no está en el extremo y no hay avisos que obliguen a frenar." };
}
