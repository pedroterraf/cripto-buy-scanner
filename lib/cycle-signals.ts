// Junta el ciclo de halving con liquidez, Tesoro y crash de bolsa en una sola
// lectura: qué fase es, qué señales empujan a comprar o a vender y qué marca hoy.

import type { CycleModel, DateWindow } from "@/lib/cycle";
import {
  CYCLE_PHASES,
  FEAR_GREED_BUY_AT,
  FEAR_GREED_SELL_AT,
  MVRV_BUY_BELOW,
  MVRV_SELL_SHARE,
} from "@/lib/cycle-config";
import { formatDeltaUsdB, formatPrice } from "@/lib/format";
import type { CrashPayload, CycleHistoryPayload, LiquidityPayload } from "@/lib/types";

export type SignalTone = "buy" | "sell" | "neutral" | "unknown";

export interface CycleSignal {
  key: string;
  label: string;
  value: string;
  tone: SignalTone;
  detail: string;
}

export type CycleAction = "comprar" | "acumular" | "mantener" | "vender" | "esperar";

export interface CycleVerdict {
  action: CycleAction;
  title: string;
  summary: string;
  buyCount: number;
  sellCount: number;
}

export interface CycleStep {
  key: string;
  title: string;
  action: "comprar" | "esperar" | "mantener" | "vender";
  window: { from: string; to: string };
  price: string | null;
  note: string;
  /** antes, ahora o pasado, contra hoy. */
  when: "antes" | "ahora" | "pasado";
}

const DAY_MS = 86_400_000;

function monthYear(iso: string): string {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("es-AR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function windowLabel(from: string, to: string): string {
  const a = monthYear(from);
  const b = monthYear(to);
  return a === b ? a : a + " – " + b;
}

function k(value: number): string {
  return value >= 1000 ? formatPrice(value / 1000, value >= 100_000 ? 0 : 1) + "k" : formatPrice(value, 0);
}

function whenOf(from: string, to: string, today: string): CycleStep["when"] {
  if (today < from) return "antes";
  if (today > to) return "pasado";
  return "ahora";
}

function pct(value: number): string {
  return Math.round(value * 100) + " %";
}

function times(value: number): string {
  return formatPrice(value, value >= 10 ? 1 : 2) + "×";
}

/** Precio realizado (de Coin Metrics) y MVRV llevado al último cierre de Binance. */
export function liveMvrv(
  model: CycleModel,
  history: CycleHistoryPayload | null,
): { value: number; realizedPrice: number } | null {
  const mvrv = history?.mvrv;
  if (!mvrv) return null;
  const close = model.lastClose ?? mvrv.price;
  return { value: close / mvrv.realizedPrice, realizedPrice: mvrv.realizedPrice };
}

function monthsUntil(date: string, today: string): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / (30.44 * DAY_MS));
}

/** La hoja de ruta: del piso actual al próximo techo. */
export function buildSteps(
  model: CycleModel,
  today: string,
  history: CycleHistoryPayload | null = null,
): CycleStep[] {
  const { next, ranges } = model;
  const realized = liveMvrv(model, history);
  const underRealized = (history?.cycles ?? [])
    .filter((cycle) => cycle.bottom?.mvrv != null && cycle.bottom.mvrv < 1)
    .map((cycle) => cycle.bottom!.date.slice(0, 4));
  const bottom = model.low && model.low.date >= model.bottomWindow.from ? model.low.date : model.bottomWindow.mid;
  const span = (window: DateWindow) => ({ from: window.from, to: window.to });
  const steps: CycleStep[] = [
    {
      key: "piso",
      title: "Piso del bear",
      action: "comprar",
      window: { from: model.bottomWindow.from, to: model.bottomWindow.to },
      price: k(model.bottomPrice.low) + " – " + k(model.bottomPrice.high),
      note:
        "Techo + " +
        ranges.bearDays.min +
        " a " +
        ranges.bearDays.max +
        " días, con una caída de −" +
        pct(ranges.drawdown.shallow) +
        " a −" +
        pct(ranges.drawdown.deep) +
        "." +
        (realized
          ? " Precio realizado " +
            k(realized.realizedPrice) +
            (underRealized.length
              ? ": los pisos de " + underRealized.join(", ") + " cerraron debajo (MVRV < 1)."
              : ".")
          : "") +
        (model.low
          ? " Mínimo hasta ahora: " +
            k(model.low.price) +
            " (" +
            Math.round(model.low.drawdown * 100) +
            " %)" +
            (model.low.confirmed ? ", confirmado." : ", sin confirmar.")
          : ""),
      when: "antes",
    },
    {
      key: "acumulacion",
      title: "Acumulación",
      action: "comprar",
      window: { from: bottom, to: next.rallyStart.mid },
      price: null,
      note: CYCLE_PHASES.acumulacion.hint,
      when: "antes",
    },
    {
      key: "rally",
      title: "Rally pre-halving",
      action: "mantener",
      window: span(next.rallyStart),
      price: null,
      note: "Arranca entre " + windowLabel(next.rallyStart.from, next.rallyStart.to) + ". " + CYCLE_PHASES.rally.hint,
      when: "antes",
    },
    {
      key: "retroceso",
      title: "Retroceso pre-halving",
      action: "comprar",
      window: { from: next.preHigh.from, to: model.nextHalving },
      price: null,
      note: CYCLE_PHASES.retroceso.hint,
      when: "antes",
    },
    {
      key: "reacumulacion",
      title: "Halving y re-acumulación",
      action: "mantener",
      window: { from: model.nextHalving, to: next.breakout.mid },
      price: null,
      note: "Halving estimado " + monthYear(model.nextHalving) + ". " + CYCLE_PHASES.reacumulacion.hint,
      when: "antes",
    },
    {
      key: "parabolico",
      title: "Parabólico: se vende por tramos",
      action: "vender",
      window: { from: next.breakout.from, to: next.top.to },
      price: k(next.topPrice.low) + " – " + k(next.topPrice.high),
      note:
        "Ruptura del máximo " +
        windowLabel(next.breakout.from, next.breakout.to) +
        "; techo " +
        windowLabel(next.top.from, next.top.to) +
        " (halving + " +
        ranges.topDays.min +
        " a " +
        ranges.topDays.max +
        " días). Precio: " +
        times(ranges.topMultiple.low) +
        " a " +
        times(ranges.topMultiple.high) +
        " el techo anterior, extrapolación débil.",
      when: "antes",
    },
    {
      key: "bear",
      title: "Próximo bear",
      action: "esperar",
      window: span(next.nextBottom),
      price: null,
      note: "Del techo al piso ~1 año. Se espera la ventana de piso para volver a comprar.",
      when: "antes",
    },
  ];
  return steps.map((step) => ({ ...step, when: whenOf(step.window.from, step.window.to, today) }));
}

export function buildSignals(
  model: CycleModel,
  liquidity: LiquidityPayload | null,
  crash: CrashPayload | null,
  today: string,
  history: CycleHistoryPayload | null = null,
): CycleSignal[] {
  const signals: CycleSignal[] = [];
  const phase = model.current?.key ?? null;

  // 1. Fase del ciclo.
  const buyPhases = ["bear", "acumulacion", "retroceso"];
  const sincetop = Math.round((Date.parse(today) - Date.parse(model.top.date)) / DAY_MS);
  let cycleTone: SignalTone = "neutral";
  if (phase === "parabolico") cycleTone = "sell";
  else if (phase && buyPhases.includes(phase)) {
    cycleTone = phase === "bear" && today < model.bottomWindow.from ? "neutral" : "buy";
  }
  signals.push({
    key: "ciclo",
    label: "Ciclo de halving",
    value: phase ? CYCLE_PHASES[phase].label : "—",
    tone: cycleTone,
    detail:
      phase === "bear"
        ? "Día " +
          sincetop +
          " desde el techo. El piso llegó entre el día " +
          model.ranges.bearDays.min +
          " y el " +
          model.ranges.bearDays.max +
          " en ciclos anteriores."
        : phase
          ? CYCLE_PHASES[phase].hint
          : "Sin datos de BTC.",
  });

  // 2. Precio contra el piso estimado.
  if (model.lastClose != null) {
    const { low, high } = model.bottomPrice;
    const close = model.lastClose;
    const near = close <= high * 1.15;
    signals.push({
      key: "precio",
      label: "BTC contra el piso estimado",
      value: k(close) + " vs " + k(low) + "–" + k(high),
      tone: phase === "parabolico" ? "neutral" : near ? "buy" : "neutral",
      detail: near
        ? close < low
          ? "Debajo del rango estimado: más barato que en cualquier bear anterior medido así."
          : "Dentro o cerca (≤ 15 %) del rango de piso estimado."
        : "Todavía " + Math.round((close / high - 1) * 100) + " % arriba del techo del rango de piso.",
    });
  }

  // 3. SMA 200 semanal: los pisos la perforan, los techos se estiran sobre ella.
  if (model.sma200w) {
    const { multiple, marks } = model.sma200w;
    const topMark = [...marks].reverse().find((mark) => mark.label.startsWith("Techo"));
    let tone: SignalTone = "neutral";
    if (multiple < 1) tone = "buy";
    else if (topMark && multiple >= topMark.multiple * 0.85) tone = "sell";
    signals.push({
      key: "sma200",
      label: "Precio / SMA 200 semanal",
      value: formatPrice(multiple, 2) + "×",
      tone,
      detail:
        marks.map((mark) => mark.label + " " + formatPrice(mark.multiple, 2) + "×").join(" · ") +
        ". Debajo de 1× fue zona de piso; cerca del múltiplo del último techo, zona de venta.",
    });
  }

  // 4. MVRV: precio contra lo que pagó en promedio cada BTC (precio realizado).
  const mvrv = liveMvrv(model, history);
  if (mvrv) {
    const cycles = history?.cycles ?? [];
    const lastTop = [...cycles].reverse().find((cycle) => cycle.top.mvrv != null);
    const sellAt = lastTop?.top.mvrv ? lastTop.top.mvrv * MVRV_SELL_SHARE : null;
    const tone: SignalTone =
      mvrv.value < MVRV_BUY_BELOW ? "buy" : sellAt != null && mvrv.value >= sellAt ? "sell" : "neutral";
    const bottoms = cycles
      .filter((cycle) => cycle.bottom?.mvrv != null)
      .map((cycle) => "piso " + cycle.bottom!.date.slice(0, 4) + " " + formatPrice(cycle.bottom!.mvrv!, 2));
    const tops = cycles
      .filter((cycle) => cycle.top.mvrv != null)
      .map((cycle) => "techo " + cycle.top.date.slice(0, 4) + " " + formatPrice(cycle.top.mvrv!, 2));
    signals.push({
      key: "mvrv",
      label: "MVRV (on-chain)",
      value: formatPrice(mvrv.value, 2) + " · realizado " + k(mvrv.realizedPrice),
      tone,
      detail:
        (tone === "buy"
          ? "BTC cotiza debajo de lo que pagó en promedio el mercado: pasó solo en los pisos. "
          : tone === "sell"
            ? "Cerca del MVRV del último techo: zona de venta. "
            : "") +
        [...bottoms, ...tops].join(" · ") +
        (sellAt != null ? ". Venta desde " + formatPrice(sellAt, 2) + "." : "."),
    });
  }

  // 5. Miedo y codicia: el pánico marcó pisos y la euforia techos.
  const fng = history?.fearGreed;
  if (fng) {
    const tone: SignalTone =
      fng.avg7 <= FEAR_GREED_BUY_AT ? "buy" : fng.avg7 >= FEAR_GREED_SELL_AT ? "sell" : "neutral";
    const marks = (history?.cycles ?? []).flatMap((cycle) => [
      ...(cycle.bottom?.fng != null ? ["piso " + cycle.bottom.date.slice(0, 4) + " " + cycle.bottom.fng] : []),
      ...(cycle.top.fng != null ? ["techo " + cycle.top.date.slice(0, 4) + " " + cycle.top.fng] : []),
    ]);
    signals.push({
      key: "fng",
      label: "Miedo y codicia",
      value: fng.value + " · " + fng.label,
      tone,
      detail:
        "Promedio 7 días " +
        formatPrice(fng.avg7, 0) +
        ". Compra con ≤ " +
        FEAR_GREED_BUY_AT +
        ", venta con ≥ " +
        FEAR_GREED_SELL_AT +
        (marks.length ? ". " + marks.join(" · ") + "." : "."),
    });
  }

  // 6. Régimen de liquidez de la Fed.
  if (liquidity) {
    const key = liquidity.regime.key;
    const tone: SignalTone =
      key === "fuerte" || key === "expandiendo"
        ? phase === "parabolico"
          ? "neutral"
          : "buy"
        : key === "contrayendo"
          ? phase === "parabolico"
            ? "sell"
            : "neutral"
          : key === "sin-datos"
            ? "unknown"
            : "neutral";
    signals.push({
      key: "liquidez",
      label: "Liquidez (Fed)",
      value: liquidity.regime.label,
      tone,
      detail:
        key === "contrayendo"
          ? "Liquidez saliendo: en bull es la señal de que se acaba; en bear, de que el piso puede tardar."
          : key === "fuerte" || key === "expandiendo"
            ? "Liquidez entrando: es el combustible del bull."
            : "Ni drena ni inyecta: no empuja para ningún lado.",
    });

    // 7. Estrés: suele preceder a un QE y marcar capitulación.
    signals.push({
      key: "estres",
      label: "Estrés de mercado",
      value: liquidity.regime.stressActive ? "Encendido" : "Apagado",
      tone: liquidity.regime.stressActive ? (phase === "parabolico" ? "sell" : "buy") : "neutral",
      detail: liquidity.regime.stressActive
        ? "Spread HY o fondeo tensos: suele anteceder a un QE y a la capitulación."
        : "Sin tensión en crédito ni en fondeo.",
    });

    // 8. Tesoro.
    const flow = liquidity.treasury;
    if (flow.last4wNet != null) {
      const draining = flow.last4wNet <= -150;
      const returning = flow.last4wNet >= 50;
      signals.push({
        key: "tesoro",
        label: "Tesoro (4 semanas)",
        value: formatDeltaUsdB(flow.last4wNet),
        tone: returning ? "buy" : draining ? "neutral" : "neutral",
        detail: draining
          ? "Está sacando dólares fuerte: viento en contra de corto plazo."
          : returning
            ? "Está devolviendo dólares al mercado."
            : "Flujo chico, no mueve la aguja.",
      });
    }
  }

  // 9. Crash de bolsa: si cae dentro de una fase de compra, es oportunidad;
  // si cae en el parabólico, es la señal de salida.
  if (crash?.window.start && crash.window.end) {
    const start = crash.window.start;
    const end = crash.window.end;
    const overlapping = model.bands.filter(
      (band) => band.projected && band.start <= end && band.end >= start,
    );
    const keys = [...new Set(overlapping.map((band) => CYCLE_PHASES[band.key].short))];
    const inBuyPhase = overlapping.some((band) => buyPhases.includes(band.key) || band.key === "rally");
    signals.push({
      key: "crash",
      label: "Crash de bolsa (pestaña Crash)",
      value: crash.window.range ?? windowLabel(start, end),
      tone: monthsUntil(start, today) <= 3 && today <= end ? (inBuyPhase ? "buy" : "sell") : "neutral",
      detail:
        "Cae sobre " +
        (keys.length ? keys.join(" / ") : "—") +
        " del ciclo de BTC. " +
        (inBuyPhase
          ? "En 2020 el crash del COVID cayó igual, antes del halving, y fue la última gran compra del ciclo."
          : "Un crash en el parabólico suele marcar el techo."),
    });
  }

  return signals;
}

export function buildVerdict(model: CycleModel, signals: CycleSignal[]): CycleVerdict {
  const buyCount = signals.filter((signal) => signal.tone === "buy").length;
  const sellCount = signals.filter((signal) => signal.tone === "sell").length;
  const phase = model.current?.key ?? null;

  if (phase === "parabolico") {
    if (sellCount >= 3) {
      return {
        action: "vender",
        title: "Vender por tramos",
        summary: "Parabólico con varias señales de techo a la vez: es la ventana de venta del plan.",
        buyCount,
        sellCount,
      };
    }
    return {
      action: "mantener",
      title: "Mantener y vender en TPs",
      summary: "Bull en curso. Se venden los TPs escritos; el techo por tiempo es " +
        windowLabel(model.next.top.from, model.next.top.to) + ".",
      buyCount,
      sellCount,
    };
  }

  if (phase === "rally" || phase === "reacumulacion") {
    return {
      action: "mantener",
      title: "Mantener, completar sin perseguir",
      summary: "Entre el piso y el bull. Se llenan zonas que no se llenaron, no se compra arriba.",
      buyCount,
      sellCount,
    };
  }

  // Bear, acumulación o retroceso: la pregunta es cuánto comprar.
  if (buyCount >= 4) {
    return {
      action: "comprar",
      title: "Zona de compra del ciclo",
      summary: "Varias señales de piso a la vez. Comprar escalonado en las zonas escritas, no todo junto.",
      buyCount,
      sellCount,
    };
  }
  if (buyCount >= 2) {
    return {
      action: "acumular",
      title: "Acumular de a poco",
      summary:
        "El ciclo ya está en zona de piso, pero no todas las señales acompañan. Primeros tramos en zona; " +
        "la reserva para si perfora o si llega la ventana de crash.",
      buyCount,
      sellCount,
    };
  }
  return {
    action: "esperar",
    title: "Esperar",
    summary: "Todavía no coinciden las señales de piso.",
    buyCount,
    sellCount,
  };
}
