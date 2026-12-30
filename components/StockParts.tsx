"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { formatPct, formatPrice, formatShortDate, formatUsdMillions } from "@/lib/format";
import { CORE_KEYS, LIMITS, VERDICT_LABEL } from "@/lib/stocks-config";
import type { CriterionStatus, StockMatch, StockRow } from "@/lib/stocks-types";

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

/** La nota de los 6 fundamentales: es la principal. */
export function Grade({ row }: { row: StockRow }) {
  return <b className={goodGrade(row) ? "stk-grade-ok" : undefined}>{gradeText(row)}</b>;
}

/** Precio desde el que hay margen de seguridad; null si no se pudo estimar el valor. */
export function buyBelow(row: StockRow): number | null {
  return row.intrinsicValue == null ? null : row.intrinsicValue * (1 - LIMITS.marginOfSafety);
}

/** Precio contra el valor estimado: −0,2 = 20 % por debajo. null si no se pudo estimar. */
export function valueGap(row: StockRow): number | null {
  return row.intrinsicValue == null ? null : row.price / row.intrinsicValue - 1;
}

export const isUnderValue = (row: StockRow) => (valueGap(row) ?? 0) < 0;

/** Primero los fundamentales: con menos de 5 no se resalta ninguna compra. */
const goodGrade = (row: StockRow) => corePassed(row) >= CORE_KEYS.length - 1;

/** Cumple 5 o 6 fundamentales y, según los extras, es buena y barata. */
export const isBargain = (row: StockRow) => goodGrade(row) && row.verdict === "oportunidad";

function inBuyZone(row: StockRow): boolean {
  const buy = buyBelow(row);
  return goodGrade(row) && buy != null && row.price <= buy;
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

/** Lo que dicen los 10 criterios extra. */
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

/** Abre la ficha de cualquier acción de EE.UU., esté o no en la lista. Busca por ticker o nombre. */
export function TickerSearch() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [matches, setMatches] = useState<StockMatch[]>([]);
  const [message, setMessage] = useState("");
  const query = value.trim();

  // Sugerencias mientras se escribe. Si fallan, el botón igual busca y avisa.
  useEffect(() => {
    if (query.length < 2) return;
    let current = true;
    const timer = window.setTimeout(() => {
      findStocks(query).then(
        (found) => current && setMatches(found),
        () => undefined,
      );
    }, 250);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!query) return;
    const ticker = query.toUpperCase().replace(".", "-");
    setMessage("Buscando…");
    let found: StockMatch[];
    try {
      found = await findStocks(query);
    } catch {
      // Sin buscador todavía se puede abrir un ticker escrito tal cual.
      if (/^[A-Z]{1,5}(-[A-Z]{1,2})?$/.test(ticker)) router.push("/acciones/" + ticker);
      else setMessage("El buscador no responde. Probá con el ticker, por ejemplo UBER.");
      return;
    }
    const match = found.find((item) => item.ticker === ticker) ?? found[0];
    if (match) router.push("/acciones/" + encodeURIComponent(match.ticker));
    else setMessage("No encontré “" + query + "” entre las acciones que cotizan en EE.UU.");
  }

  return (
    <div className="stk-find">
      <form className="stk-search" role="search" onSubmit={submit}>
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setMatches([]);
            setMessage("");
          }}
          placeholder="Analizar otra: UBER o Coca-Cola"
          aria-label="Buscar una empresa por ticker o nombre"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
        />
        <button type="submit" disabled={!query}>
          Analizar
        </button>
      </form>
      {message ? <p className="stk-pending" role="status">{message}</p> : null}
      {!message && matches.length ? (
        <ul className="stk-matches" aria-label="Resultados">
          {matches.slice(0, 5).map((match) => (
            <li key={match.ticker}>
              <Link href={"/acciones/" + encodeURIComponent(match.ticker)} prefetch={false}>
                <b>{match.ticker}</b> <span>{match.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

async function findStocks(query: string): Promise<StockMatch[]> {
  const response = await fetch("/api/acciones/buscar?q=" + encodeURIComponent(query));
  if (!response.ok) throw new Error("API " + response.status);
  return (await response.json()) as StockMatch[];
}
