"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useDesktop, useEscape } from "@/components/AppShell";
import { IndicatorCard, SignalRule } from "@/components/MacroParts";
import { MacroHeader } from "@/components/MacroHeader";
import { MobileSheet } from "@/components/MobileSheet";
import { StockChart } from "@/components/StockChart";
import { useStocks } from "@/components/StocksShell";
import { formatPct, formatPctLevel, formatPrice, formatShortDate } from "@/lib/format";
import { INDEX_DISCLAIMER, INDICES } from "@/lib/indices-config";
import type { IndexRow, IndexSituation, OutcomeStats } from "@/lib/indices-types";
import { compareMoments, momentOf, readContext, type ContextLevel, type Moment } from "@/lib/market-context";

const CONTEXT_TEXT: Record<ContextLevel, { title: string; blurb: string }> = {
  favorable: { title: "Contexto a favor", blurb: "Casi todo lo que suele anticipar problemas está tranquilo." },
  mixto: { title: "Contexto mixto", blurb: "Hay señales en contra, pero son minoría." },
  adverso: { title: "Contexto en contra", blurb: "La mitad de las señales o más avisa: conviene entrar en partes." },
  "sin-datos": { title: "Faltan datos", blurb: "Todavía no hay señales suficientes para opinar." },
};

const SITUATION: Record<IndexSituation, string> = {
  caida: "20% o más bajo el máximo",
  arriba: "sobre su promedio",
  abajo: "bajo su promedio",
};

const share = (value: number) => formatPctLevel(value * 100, 0);
const signed = (value: number) => formatPct(value * 100, 0);

function StatsRow({ label, stats }: { label: string; stats: OutcomeStats | null }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      {stats ? (
        <>
          <td>{share(stats.winRate)}</td>
          <td>{signed(stats.median)}</td>
          <td>{signed(stats.bad)}</td>
        </>
      ) : (
        <td colSpan={3}>pocos casos</td>
      )}
    </tr>
  );
}

interface IndexCardProps {
  row: IndexRow;
  moment: Moment;
  selected: boolean;
  onOpen: () => void;
}

function IndexCard({ row, moment, selected, onOpen }: IndexCardProps) {
  return (
    <article className={`liq-card idx-card idx-${moment.key}${selected ? " idx-open" : ""}`}>
      <header className="idx-head">
        <h3>
          {row.name} <span>{row.etf}</span>
        </h3>
        <b>
          US$ {formatPrice(row.price, 2)}
          {row.changePct == null ? null : (
            <small className={row.changePct >= 0 ? "tone-up" : "tone-down"}> {formatPct(row.changePct)}</small>
          )}
        </b>
      </header>
      <p className="idx-moment">{moment.label}</p>
      <p className="crash-note">{moment.why}</p>
      <dl className="idx-facts">
        <div>
          <dt>Desde el máximo</dt>
          <dd>{signed(row.drawdown)}</dd>
        </div>
        <div>
          <dt>Contra su promedio</dt>
          <dd>{signed(row.averageGap)}</dd>
        </div>
        <div>
          <dt>Último año</dt>
          <dd>{signed(row.year)}</dd>
        </div>
      </dl>
      <table className="idx-stats">
        <caption>Un año después de entrar, desde {row.since.slice(0, 4)}</caption>
        <thead>
          <tr>
            <td />
            <th scope="col">Subió</th>
            <th scope="col">Típico</th>
            <th scope="col">Año malo</th>
          </tr>
        </thead>
        <tbody>
          <StatsRow label={"Como hoy (" + SITUATION[row.situation] + ")"} stats={row.similar} />
          <StatsRow label="Cualquier momento" stats={row.always} />
        </tbody>
      </table>
      <p className="liq-hint">
        {row.about} Máximo: semana del {formatShortDate(row.athDate)}.
        {row.similar ? " Situación vista en " + row.similar.episodes + (row.similar.episodes === 1 ? " momento." : " momentos.") : ""}
      </p>
      <button type="button" className="idx-chart-btn" aria-pressed={selected} onClick={onOpen}>
        Ver gráfico
      </button>
    </article>
  );
}

/** Ruta /acciones/indices: cómo está el contexto y qué índice está mejor ubicado. */
export function IndicesView() {
  const { indices, liquidity, crash, fed } = useStocks();
  const desktop = useDesktop();
  const { data, error } = indices;
  const [etf, setEtf] = useState<string | null>(null);
  const [sheetRow, setSheetRow] = useState<IndexRow | null>(null);
  const close = () => setEtf(null);
  useEscape(close);

  const context = useMemo(
    () => readContext(liquidity.data, crash.data, fed.data),
    [liquidity.data, crash.data, fed.data],
  );
  // Mientras cargan las señales no se muestra un veredicto que después cambie.
  const contextReady = [liquidity, crash, fed].every((state) => state.data || state.error);
  const ranked = useMemo(
    () => (data?.rows ?? []).map((row) => ({ row, moment: momentOf(row, context.level) })).sort(compareMoments),
    [data, context.level],
  );
  const picked = ranked.find((item) => item.row.etf === etf)?.row ?? null;
  // La hoja móvil conserva el último índice mientras se cierra.
  useEffect(() => {
    if (picked) setSheetRow(picked);
  }, [picked]);

  const text = CONTEXT_TEXT[context.level];
  const ready = contextReady && ranked.length > 0;
  const best = ranked.filter((item) => item.moment.key === "oferta" || item.moment.key === "bueno");
  const gradual = ranked.filter((item) => item.moment.key === "de-a-poco");
  const names = (items: typeof ranked) => items.map((item) => item.row.name + " (" + item.row.etf + ")").join(", ");
  const chartRow = (row: IndexRow) => ({ ticker: row.etf, price: row.price, ath: row.ath, intrinsicValue: null });
  const shown = picked ?? ranked[0]?.row ?? null;

  return (
    <>
      <div className="project-view">
        <MacroHeader title="Índices" state={indices} />
        <div className="liq-scroll">
          <div className="liq-body">
            {error ? <p className="err">{error}</p> : null}
            {data?.failed.length ? (
              <p className="liq-note liq-off-note">No pude leer: {data.failed.join(", ")}</p>
            ) : null}

            <section className={`liq-regime idx-context idx-ctx-${context.level}`} aria-live="polite">
              {ready ? (
                <>
                  <span className="liq-kicker">¿Es buen momento para entrar en índices?</span>
                  <h2>
                    {best.length > gradual.length ? "Sí, es buen momento" : gradual.length ? "De a poco" : "Ninguno se destaca"}
                  </h2>
                  {best.length ? <p className="liq-blurb">{best.length === 1 ? "El mejor ubicado" : "Los mejor ubicados"}: {names(best)}.</p> : null}
                  {gradual.length ? <p className="liq-blurb">Para entrar en partes: {names(gradual)}.</p> : null}
                  <h3 className="liq-subhead">
                    {text.title} · {context.good} de {context.known} señales a favor
                  </h3>
                  <p className="liq-note">{text.blurb}</p>
                  <ul className="liq-rules">
                    {context.signals.map((signal) => (
                      <SignalRule key={signal.label} rule={signal} bad={false} />
                    ))}
                  </ul>
                  <p className="idx-link">
                    Si la bolsa está cara y en qué etapa estamos: <Link href="/acciones/macro">Macro</Link>. El detalle está en <Link href="/acciones/fed">Fed</Link>,{" "}
                    <Link href="/acciones/liquidez">Liquidez</Link> y <Link href="/acciones/crash">Crash</Link>.
                  </p>
                </>
              ) : (
                <p className="liq-note">{error ? "Sin datos de índices." : "Cargando índices y contexto…"}</p>
              )}
            </section>

            {ready ? (
              <section className="liq-cards-block">
                <h2>Qué índice</h2>
                <p className="liq-note">Primero los mejor ubicados; a igual momento, el que más veces subió a un año.</p>
                <div className="liq-grid idx-grid">
                  {ranked.map(({ row, moment }) => (
                    <IndexCard
                      key={row.etf}
                      row={row}
                      moment={moment}
                      selected={row.etf === etf}
                      onOpen={() => {
                        setEtf(row.etf);
                        if (desktop) document.getElementById("idx-chart")?.scrollIntoView({ block: "center" });
                      }}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {desktop && shown ? (
              <div className="stk-chart-box" id="idx-chart">
                <StockChart row={chartRow(shown)} />
              </div>
            ) : null}

            {fed.data ? (
              <section className="liq-cards-block">
                <h2>¿Está cara la bolsa?</h2>
                <div className="liq-grid">
                  <IndicatorCard indicator={fed.data.buffett} />
                </div>
              </section>
            ) : null}

            <section className="liq-agenda">
              <h2>Cómo se decide</h2>
              <ul className="idx-how">
                <li>
                  <b>Muy buen momento:</b> un índice firme cae 20% o más desde su máximo.
                </li>
                <li>
                  <b>Buen momento:</b> está sobre su promedio de 40 semanas y el contexto no está en contra.
                </li>
                <li>
                  <b>De a poco:</b> está bajo su promedio, o el contexto está en contra. Conviene partir la compra.
                </li>
                <li>
                  <b>Solo como complemento:</b> índices que, entrando en cualquier momento, subieron a un año menos de 70% de
                  las veces, o con menos de 15 años de historia. En esos una gran caída no fue garantía de nada.
                </li>
                <li>
                  La Fed, la liquidez y el crash bajan la nota, pero no la suben: solos no sirvieron para elegir el momento.
                </li>
                <li>
                  “Año malo”: uno de cada diez casos terminó así o peor. Esperar también cuesta: mirá cuántas veces subió
                  entrando en cualquier momento.
                </li>
              </ul>
            </section>

            <p className="liq-disclaimer">
              Precios de Yahoo ({INDICES.length} ETF). {INDEX_DISCLAIMER}
            </p>
          </div>
        </div>
      </div>
      {desktop ? null : (
        <MobileSheet open={Boolean(picked)} onClose={close}>
          {picked ?? sheetRow ? <StockChart row={chartRow((picked ?? sheetRow) as IndexRow)} onClose={close} /> : null}
        </MobileSheet>
      )}
    </>
  );
}
