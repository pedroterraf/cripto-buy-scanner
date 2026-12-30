"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useDesktop, useEscape } from "@/components/AppShell";
import { MobileSheet } from "@/components/MobileSheet";
import { StockChart } from "@/components/StockChart";
import {
  corePassed,
  CriteriaDots,
  DrawdownBar,
  Grade,
  isBargain,
  isUnderValue,
  meetsCore,
  PriceZones,
  sizeText,
  TickerSearch,
  Verdict,
} from "@/components/StockParts";
import { useStocks } from "@/components/StocksShell";
import { formatMultiple, formatPct, formatPrice } from "@/lib/format";
import { CORE_KEYS, DEEP_DRAWDOWN, WATCHLIST } from "@/lib/stocks-config";
import type { StockRow } from "@/lib/stocks-types";

type SortKey = "caida" | "criterios";

const share = (row: StockRow) => (row.measured ? row.passed / row.measured : 0);

function cardTone(row: StockRow): string {
  return isBargain(row) ? "buy" : "wait";
}

/** Ruta /acciones: calidad del negocio y distancia al máximo histórico. */
export function StocksScanner() {
  const desktop = useDesktop();
  const { entries, scanning, scan } = useStocks();
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [sheetRow, setSheetRow] = useState<StockRow | null>(null);
  const [sort, setSort] = useState<SortKey>("caida");
  const [level, setLevel] = useState<0 | 5 | 6>(6);
  const [deepOnly, setDeepOnly] = useState(false);
  const [cheapOnly, setCheapOnly] = useState(false);
  const [underOnly, setUnderOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const rows = useMemo(
    () => WATCHLIST.map((ticker) => entries[ticker]?.row).filter((row): row is StockRow => Boolean(row)),
    [entries],
  );
  const failed = WATCHLIST.filter((ticker) => entries[ticker]?.error);
  const pending = WATCHLIST.filter((ticker) => !entries[ticker]).length;
  const listed = useMemo(
    () =>
      rows
        .filter(
          (row) =>
            corePassed(row) >= level &&
            (!deepOnly || row.drawdown <= DEEP_DRAWDOWN) &&
            (!cheapOnly || isBargain(row)) &&
            (!underOnly || isUnderValue(row)),
        )
        .sort((a, b) =>
          sort === "caida"
            ? a.drawdown - b.drawdown
            : corePassed(b) - corePassed(a) || share(b) - share(a) || a.drawdown - b.drawdown,
        ),
    [rows, level, deepOnly, cheapOnly, underOnly, sort],
  );
  const selected = rows.find((row) => row.ticker === selectedTicker) ?? null;

  // La hoja móvil conserva la última acción mientras se cierra.
  useEffect(() => {
    if (selected) setSheetRow(selected);
  }, [selected]);

  const close = () => setSelectedTicker(null);
  useEscape(close);

  const lastPrice = rows.reduce((max, row) => (row.priceAt > max ? row.priceAt : max), "");
  const stamp = lastPrice
    ? "Yahoo · último precio " +
      new Date(lastPrice).toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Sin datos";
  const shown = selected ?? sheetRow;
  const applied = [
    level === 6 ? "6 de 6" : level === 5 ? "5 o más" : "Todas",
    deepOnly ? "≥30% abajo" : "",
    cheapOnly ? "baratas" : "",
    underOnly ? "bajo su valor" : "",
    sort === "caida" ? "más caída" : "más fundamentales",
  ].filter(Boolean).join(" · ");

  return (
    <>
      <header className="topbar">
        <div>
          <h1>Acciones</h1>
          <div className="stamp">{stamp}</div>
        </div>
        <button
          className={`scan${scanning ? " scanning" : ""}`}
          type="button"
          disabled={scanning}
          aria-busy={scanning}
          onClick={() => void scan()}
        >
          <span className="scan-label">Escanear</span>
          <span className="scan-loader" aria-hidden="true" />
        </button>
      </header>

      <div className="workspace">
        <div className="sidebar">
          <section className="tally">
            <div>
              <span>Baratas</span>
              <strong className="buy-count">
                {rows.length ? rows.filter(isBargain).length : "—"}
              </strong>
            </div>
            <div>
              <span>Cumplen 6</span>
              <strong>{rows.length ? rows.filter(meetsCore).length : "—"}</strong>
            </div>
            <div>
              <span>Cumplen 5</span>
              <strong>{rows.length ? rows.filter((row) => corePassed(row) === 5).length : "—"}</strong>
            </div>
            <div>
              <span>Total</span>
              <strong>{rows.length || "—"}</strong>
            </div>
          </section>
          <TickerSearch />
          <button
            type="button"
            className="stk-filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls="stk-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <b>Filtros</b>
            <span>{applied}</span>
            <strong>{rows.length ? listed.length : "—"}</strong>
            <i aria-hidden="true">{filtersOpen ? "▴" : "▾"}</i>
          </button>
          <div
            id="stk-filters"
            className="wait-sort stk-sort"
            role="group"
            aria-label="Ordenar y filtrar"
            hidden={!filtersOpen}
          >
            <button type="button" aria-pressed={sort === "caida"} onClick={() => setSort("caida")}>
              Más caída
            </button>
            <button
              type="button"
              aria-pressed={sort === "criterios"}
              onClick={() => setSort("criterios")}
            >
              Más fundamentales
            </button>
            <button type="button" aria-pressed={level === 6} onClick={() => setLevel(level === 6 ? 0 : 6)}>
              6 de 6
            </button>
            <button type="button" aria-pressed={level === 5} onClick={() => setLevel(level === 5 ? 0 : 5)}>
              5 o más
            </button>
            <button type="button" aria-pressed={deepOnly} onClick={() => setDeepOnly((on) => !on)}>
              ≥30% abajo
            </button>
            <button type="button" aria-pressed={cheapOnly} onClick={() => setCheapOnly((on) => !on)}>
              Barata (extra)
            </button>
            <button type="button" aria-pressed={underOnly} onClick={() => setUnderOnly((on) => !on)}>
              Bajo su valor
            </button>
          </div>
          <div className="list">
            {pending ? (
              <p className="stk-pending" role="status">
                Leyendo balances de la SEC: faltan {pending} de {WATCHLIST.length}. La primera vez tarda
                cerca de un minuto.
              </p>
            ) : null}
            {listed.map((row) => (
              <article
                key={row.ticker}
                className={`card ${cardTone(row)}${row.ticker === selectedTicker ? " open" : ""}`}
              >
                <button
                  type="button"
                  className="card-main"
                  aria-label={`${row.ticker}, ${corePassed(row)} de ${CORE_KEYS.length} fundamentales, abrir gráfico`}
                  onClick={() => setSelectedTicker(row.ticker)}
                >
                  <div className="card-top">
                    <span className="ticker">
                      {row.ticker}
                      <span className="stk-score">
                        {corePassed(row)}/{CORE_KEYS.length}
                      </span>
                      <CriteriaDots row={row} />
                    </span>
                    <span className="spot">
                      {formatPrice(row.price, 2)}
                      {row.changePct != null ? (
                        <small className={row.changePct >= 0 ? "tone-up" : "tone-down"}>
                          {" "}
                          {formatPct(row.changePct)}
                        </small>
                      ) : null}
                    </span>
                  </div>
                  <div className="val-line">
                    <Grade row={row} />
                    <span>
                      Extras: <Verdict row={row} />
                    </span>
                    <span>{row.pe != null ? "P/E " + formatMultiple(row.pe) : "Sin ganancia"}</span>
                  </div>
                  <DrawdownBar row={row} />
                  <PriceZones row={row} />
                </button>
                <div className="card-foot">
                  <p className="hint stk-hint">{row.name} · {sizeText(row)}</p>
                  <Link
                    className="dossier-btn stk-info"
                    href={"/acciones/" + row.ticker}
                    prefetch={false}
                    aria-label={`${row.ticker}, abrir fundamentales`}
                  >
                    <span aria-hidden="true">i</span>
                  </Link>
                </div>
              </article>
            ))}
            {!pending && !listed.length ? <p className="stk-pending">Ninguna acción con ese filtro.</p> : null}
          </div>
          {failed.length ? (
            <p className="err">
              No pude actualizar {failed.join(", ")}: {entries[failed[0]].error}
            </p>
          ) : null}
        </div>

        {desktop ? (
          selected ? (
            <StockChart row={selected} />
          ) : (
            <div className="chart-pane empty">
              Tocá una acción para ver su gráfico, o la i para ver sus fundamentales.
            </div>
          )
        ) : null}
      </div>

      {desktop ? null : (
        <MobileSheet open={Boolean(selected)} onClose={close}>
          {shown ? <StockChart row={shown} onClose={close} /> : null}
        </MobileSheet>
      )}
    </>
  );
}
