"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useEscape } from "@/components/AppShell";
import { StockChart } from "@/components/StockChart";
import { corePassed, DrawdownBar, gradeText, PriceZones, STATUS_MARK, STATUS_TEXT, Verdict } from "@/components/StockParts";
import { StockProfile } from "@/components/StockProfile";
import { useStocks } from "@/components/StocksShell";
import {
  formatMultiple,
  formatPct,
  formatPctLevel,
  formatPrice,
  formatShortDate,
  formatUsdBillions,
} from "@/lib/format";
import { CORE_KEYS, CRITERIA, DCF, OPEN_REFRESH_MS } from "@/lib/stocks-config";
import type { StockRow } from "@/lib/stocks-types";

const GROUPS = [
  { key: "clase", title: "Los 6 fundamentales de los videos" },
  { key: "calidad", title: "Extras: ¿es un buen negocio?" },
  { key: "precio", title: "Extras: ¿está a buen precio?" },
] as const;

function Facts({ row }: { row: StockRow }) {
  const facts: Array<[string, string]> = [
    ["Market cap", row.marketCapM == null ? "—" : formatUsdBillions(row.marketCapM / 1000)],
    ["P/E", row.pe == null ? "—" : formatMultiple(row.pe)],
    ["Caja libre / cap", row.freeCashYield == null ? "—" : formatPctLevel(row.freeCashYield * 100)],
    ["Valor estimado", row.intrinsicValue == null ? "—" : "US$ " + formatPrice(row.intrinsicValue, 2)],
    ["Máximo histórico", "US$ " + formatPrice(row.ath, 2)],
    ["Último balance", formatShortDate(row.asOf)],
  ];
  return (
    <dl className="stk-facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Criteria({ row }: { row: StockRow }) {
  return GROUPS.map((group) => {
    const items = CRITERIA.map((meta, index) => ({ meta, result: row.criteria[index] })).filter(
      ({ meta }) => meta.group === group.key,
    );
    return (
      <section key={group.key}>
        <h3 className="stk-group">
          {group.title}{" "}
          <span>
            {items.filter(({ result }) => result.status === "pass").length} de {items.length}
          </span>
        </h3>
        <ul className="stk-criteria">
          {items.map(({ meta, result }) => (
            <li key={meta.key} className={"stk-item stk-is-" + result.status}>
              <span className="stk-mark" role="img" aria-label={STATUS_TEXT[result.status]}>
                {STATUS_MARK[result.status]}
              </span>
              <div>
                <b>{meta.label}</b>
                <small>{meta.rule}</small>
                <p>{result.detail}</p>
              </div>
              <strong>{result.value}</strong>
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

/** Ruta /acciones/[ticker]: los 6 fundamentales y los extras, con sus números. */
export function StockDossier({ ticker }: { ticker: string }) {
  const router = useRouter();
  const { entries, load } = useStocks();
  const entry = entries[ticker];
  const row = entry?.row ?? null;
  const back = () => router.push("/acciones");
  useEscape(back);

  useEffect(() => {
    void load(ticker);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(ticker);
    }, OPEN_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [ticker, load]);

  return (
    <div className="project-view">
      <header className="project-bar">
        <button type="button" className="back" aria-label="Volver a acciones" onClick={back}>
          ←
        </button>
        <div className="bar-main">
          <h1>{ticker}</h1>
          <div className="stamp">
            {row
              ? "Precio " +
                new Date(row.priceAt).toLocaleString("es-AR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : ""}
          </div>
        </div>
      </header>
      <div className="dossier-page">
        {entry?.error ? <p className="err" role="alert">{entry.error}</p> : null}
        {!entry ? <p className="stk-pending" role="status">Leyendo los balances de {ticker}…</p> : null}
        {row ? (
          <div className="stk-dossier">
            <section className="stk-hero">
              <div>
                <h2>{row.name}</h2>
                <p className="stk-price">
                  US$ {formatPrice(row.price, 2)}
                  {row.changePct != null ? (
                    <small className={row.changePct >= 0 ? "tone-up" : "tone-down"}>
                      {" "}
                      {formatPct(row.changePct)}
                    </small>
                  ) : null}
                </p>
                <DrawdownBar row={row} />
                <PriceZones row={row} />
              </div>
              <div className="stk-result">
                <strong>
                  {corePassed(row)}
                  <small> de {CORE_KEYS.length}</small>
                </strong>
                <span>fundamentales · {gradeText(row)}</span>
                <span>
                  Extras: {row.passed} de {row.measured} · <Verdict row={row} />
                </span>
                {row.criteria.some((item) => item.status === "unknown" || item.status === "na") ? (
                  <span>{row.criteria.filter((item) => item.status === "unknown" || item.status === "na").length} sin medir</span>
                ) : null}
              </div>
            </section>
            <StockProfile ticker={ticker} />
            <Facts row={row} />
            <Criteria row={row} />
            <div className="stk-chart-box">
              <StockChart row={row} />
            </div>
            <p className="val-note val-source">
              Balances: {row.source === "Yahoo" ? "Yahoo Finance" : row.source === "SEC" ? "SEC (10-K y 10-Q)" : "SEC y, el último trimestre, Yahoo Finance"}, últimos 12 meses. Precio: Yahoo Finance.
              Instituciones y deuda/patrimonio: Finviz. El valor estimado
              descuenta la caja libre a 10 años al {formatPctLevel(DCF.discount * 100, 0)}
              {row.growthUsed != null
                ? ", creciendo " + formatPctLevel(row.growthUsed * 100, 0) + " por año al principio"
                : ""}
              ; cambia mucho con esos supuestos. No es asesoramiento financiero.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
