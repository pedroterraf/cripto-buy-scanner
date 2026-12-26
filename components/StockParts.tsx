"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatPct, formatPrice, formatShortDate } from "@/lib/format";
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

/** Precio desde el que hay margen de seguridad; null si no se pudo estimar el valor. */
export function buyBelow(row: StockRow): number | null {
  return row.intrinsicValue == null ? null : row.intrinsicValue * (1 - LIMITS.marginOfSafety);
}

/** Como las zonas de cripto: hasta dónde comprar, valor estimado y máximo. */
export function PriceZones({ row }: { row: StockRow }) {
  const buy = buyBelow(row);
  return (
    <div className="prices">
      <span className={"chip" + (buy != null && row.price <= buy ? " active" : "")}>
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

/** Diez puntos, uno por criterio, en el orden de la guía. */
export function CriteriaDots({ row }: { row: StockRow }) {
  return (
    <span className="stk-dots" role="img" aria-label={row.passed + " de " + row.measured + " criterios"}>
      {row.criteria.map((item) => (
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
