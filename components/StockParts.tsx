"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatPct, formatPrice, formatShortDate, formatUsdMillions } from "@/lib/format";
import { CORE_KEYS, LIMITS, VERDICT_LABEL } from "@/lib/stocks-config";
import type { CriterionStatus, StockRow } from "@/lib/stocks-types";

export const STATUS_MARK: Record<CriterionStatus, string> = {
  pass: "✓",
  fail: "✗",
  unknown: "?",
  na: "–",
};

export const STATUS_TEXT: Record<CriterionStatus, string> = {
  pass: "cumple",
  fail: "no cumple",
  unknown: "sin dato",
  na: "no aplica",
};

/** Cuántos de los 6 fundamentales cumple. Un dato que falta no cuenta como cumplido. */
export function corePassed(row: StockRow): number {
  return row.criteria.filter((item) => item.status === "pass" && CORE_KEYS.includes(item.key)).length;
}

export const meetsCore = (row: StockRow) => corePassed(row) === CORE_KEYS.length;

export const sizeText = (row: StockRow) =>
  row.marketCapM == null ? "Tamaño sin dato" : formatUsdMillions(row.marketCapM);

/** Como en la clase: 6 de 6 es excelente; 5 de 6, buena. */
export function gradeText(row: StockRow): string {
  const passed = corePassed(row);
  if (passed === CORE_KEYS.length) return "Excelente";
  return passed === CORE_KEYS.length - 1 ? "Buena" : "No llega";
}

/** Precio desde el que hay margen de seguridad; null si no se pudo estimar el valor. */
export function buyBelow(row: StockRow): number | null {
  return row.intrinsicValue == null ? null : row.intrinsicValue * (1 - LIMITS.marginOfSafety);
}

/** Cumple los dos criterios de precio y la segunda opinión la da por buena. */
export const isBargain = (row: StockRow) => row.verdict === "oportunidad";

function inBuyZone(row: StockRow): boolean {
  const buy = buyBelow(row);
  return buy != null && row.price <= buy;
}

/** Como las zonas de cripto: hasta dónde comprar, valor estimado y máximo. */
export function PriceZones({ row }: { row: StockRow }) {
  const buy = buyBelow(row);
  return (
    <div className="prices">
      <span className={"chip" + (inBuyZone(row) ? " active" : "")}>
        <b>Compra hasta</b>
        {buy == null ? "Sin dato" : formatPrice(buy, 2)}
      </span>
      <span className="chip">
        <b>Valor estimado</b>
        {row.intrinsicValue == null ? "Sin dato" : formatPrice(row.intrinsicValue, 2)}
      </span>
      <span className="chip">
        <b>Máximo</b>
        {formatPrice(row.ath, 2)}
      </span>
    </div>
  );
}

export function Verdict({ row }: { row: StockRow }) {
  return <b className={"stk-verdict stk-" + row.verdict}>{VERDICT_LABEL[row.verdict]}</b>;
}

/** Seis puntos, uno por fundamental, en el orden de la clase. */
export function CriteriaDots({ row }: { row: StockRow }) {
  return (
    <span className="stk-dots" role="img" aria-label={corePassed(row) + " de " + CORE_KEYS.length + " fundamentales"}>
      {row.criteria.filter((item) => CORE_KEYS.includes(item.key)).map((item) => (
        <i key={item.key} className={"stk-dot-" + item.status} />
      ))}
    </span>
  );
}

/** Dónde está el precio entre cero y el máximo histórico. */
export function DrawdownBar({ row }: { row: StockRow }) {
  return (
    <div className="stk-draw">
      <div className="stk-draw-track" aria-hidden="true">
        <span style={{ width: (1 + row.drawdown) * 100 + "%" }} />
      </div>
      <span>
        <b>{formatPct(row.drawdown * 100, 0)}</b> desde el máximo, semana del {formatShortDate(row.athDate)}
      </span>
    </div>
  );
}

/** Abre la ficha de cualquier ticker de EE.UU., esté o no en la lista. */
export function TickerSearch() {
  const router = useRouter();
  const [value, setValue] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const ticker = value.trim().toUpperCase().replace(".", "-");
    if (ticker) router.push("/acciones/" + encodeURIComponent(ticker));
  }
  return (
    <form className="stk-search" role="search" onSubmit={submit}>
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Otro ticker: UBER"
        aria-label="Buscar ticker"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        maxLength={8}
      />
      <button type="submit" disabled={!value.trim()}>
        Analizar
      </button>
    </form>
  );
}
