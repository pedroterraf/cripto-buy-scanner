"use client";

import Link from "next/link";
import { useMemo } from "react";
import { IndicatorCard, SignalRule } from "@/components/MacroParts";
import { MacroHeader } from "@/components/MacroHeader";
import { isUnderValue, meetsCore, valueGap } from "@/components/StockParts";
import { useStocks } from "@/components/StocksShell";
import { formatPct, formatPctLevel, formatPrice } from "@/lib/format";
import { actionOf, stageView } from "@/lib/macro";
import { ACTIONS, MACRO_DISCLAIMER, MATURE_HISTORY, MATURE_NOTE, STAGES, VALUATIONS, WAIT_LIMIT_NOTE, WAITING_NOTE } from "@/lib/macro-config";
import { readContext } from "@/lib/market-context";

const share = (value: number) => formatPctLevel(value, 0);

/** De las acciones de la lista, cuántas están bajo su valor estimado. */
function StockValuation() {
  const { entries, scanning } = useStocks();
  const rows = Object.values(entries).flatMap(({ row }) => (row?.intrinsicValue != null ? [row] : []));
  const under = rows.filter(isUnderValue);
  const cheap = under.length;
  const best = under.filter(meetsCore).sort((a, b) => (valueGap(a) ?? 0) - (valueGap(b) ?? 0));
  return (
    <section className="liq-agenda">
      <h2>¿Y cada acción?</h2>
      {scanning || !rows.length ? (
        <p className="liq-note">{scanning ? "Revisando la lista de acciones…" : "Sin valores estimados."}</p>
      ) : (
        <>
          <p className="liq-blurb">
            {cheap} de {rows.length} acciones de la lista cotizan por debajo de su valor estimado. De esas, {best.length}{" "}
            cumplen además los 6 fundamentales:
          </p>
          <table className="idx-stats mac-levels mac-stocks">
            <thead>
              <tr>
                <th scope="col">Acción</th>
                <th scope="col">Precio</th>
                <th scope="col">Valor est.</th>
                <th scope="col">Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {best.map((row) => (
                <tr key={row.ticker}>
                  <th scope="row">
                    <Link href={"/acciones/" + row.ticker} prefetch={false}>
                      {row.ticker}
                    </Link>
                    <span>{row.name}</span>
                  </th>
                  <td>{formatPrice(row.price, 2)}</td>
                  <td>{formatPrice(row.intrinsicValue ?? 0, 2)}</td>
                  <td>{formatPct((valueGap(row) ?? 0) * 100, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="liq-note">
            Ojo con petróleo, oro y chips: si están en un buen momento del ciclo, el valor estimado sale inflado y la
            diferencia parece mayor de lo que es.
          </p>
        </>
      )}
      <p className="liq-note">
        Con la bolsa cara puede haber empresas baratas, y al revés. El valor estimado es aproximado. Para ver
        todas, usá el filtro “Bajo su valor” en <Link href="/acciones">la lista</Link>.
      </p>
    </section>
  );
}

/** Ruta /acciones/macro: etapa de la economía, precio de la bolsa y qué hacer. */
export function MacroView() {
  const { macro, liquidity, crash, fed } = useStocks();
  const { data, error } = macro;
  const context = useMemo(
    () => readContext(liquidity.data, crash.data, fed.data),
    [liquidity.data, crash.data, fed.data],
  );
  // Mientras cargan las señales no se muestra un veredicto que después cambie.
  const ready = data && [liquidity, crash, fed].every((state) => state.data || state.error);
  const action = ready ? actionOf(data, context.level) : null;
  const current = ACTIONS.find((item) => item.key === action?.key);
  const view = ready && data.stage ? stageView(data.stage, fed.data) : null;
  const stage = STAGES.find((item) => item.key === view?.key);
  const valuation = data?.valuation ? VALUATIONS[data.valuation.key] : null;
  const percentile = data?.valuation ? data.valuation.percentile * 100 : null;

  return (
    <div className="project-view">
      <MacroHeader title="Macro" state={macro} />
      <div className="liq-scroll">
        <div className="liq-body">
          {error ? <p className="err">{error}</p> : null}
          {data?.failed.length ? <p className="liq-note liq-off-note">Sin datos de: {data.failed.join(", ")}</p> : null}

          <section className={`liq-regime mac-now mac-${action?.key ?? "sin-datos"}`} aria-live="polite">
            {ready ? (
              <>
                <span className="liq-kicker">¿Qué hacer hoy con la bolsa?</span>
                <h2>{current?.label ?? "Faltan datos para opinar"}</h2>
                {action ? <p className="liq-blurb">{action.why}</p> : null}
                {current ? <p className="liq-note">{current.how}</p> : null}
                <dl className="mac-facts">
                  <div>
                    <dt>Etapa</dt>
                    <dd>{stage?.label ?? "Sin datos"}</dd>
                  </div>
                  <div>
                    <dt>Precio</dt>
                    <dd>{valuation?.label ?? "Sin datos"}</dd>
                  </div>
                  <div>
                    <dt>Desde el máximo</dt>
                    <dd>{formatPct(data.market.drawdown * 100, 0)}</dd>
                  </div>
                  <div>
                    <dt>Señales a favor</dt>
                    <dd>
                      {context.good} de {context.known}
                    </dd>
                  </div>
                </dl>
                <p className="idx-link">
                  Qué índice está mejor ubicado: <Link href="/acciones/indices">Índices</Link>.
                </p>
              </>
            ) : (
              <p className="liq-note">{error ? "Sin datos." : "Cargando la situación macro…"}</p>
            )}
          </section>

          {data ? (
            <>
              <section className="liq-agenda">
                <h2>En qué etapa estamos</h2>
                <ol className="mac-stages">
                  {STAGES.map((item) => (
                    <li key={item.key} aria-current={item.key === stage?.key ? "step" : undefined}>
                      {item.label}
                    </li>
                  ))}
                </ol>
                <p className="liq-blurb">{stage?.blurb ?? (ready ? "No pude leer el desempleo o la curva de tasas." : "Cargando…")}</p>
                <ul className="liq-rules">
                  {view?.signals.map((signal) => <SignalRule key={signal.label} rule={signal} bad={false} />)}
                </ul>
                <p className="liq-note">
                  Es madura cuando la inflación está alta y la Fed viene subiendo la tasa.
                </p>
                <h3 className="liq-subhead">Cómo le fue a la bolsa en expansiones maduras</h3>
                <table className="idx-stats mac-levels">
                  <caption>S&amp;P 500 un año después de entrar, desde 1970</caption>
                  <thead>
                    <tr>
                      <td />
                      <th scope="col">Subió</th>
                      <th scope="col">Típico</th>
                      <th scope="col">Año malo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MATURE_HISTORY.map((item) => (
                      <tr key={item.label}>
                        <th scope="row">{item.label}</th>
                        <td>{share(item.up1y)}</td>
                        <td>{formatPct(item.typical, 0)}</td>
                        <td>{formatPct(item.bad1y, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="liq-note">{MATURE_NOTE}</p>
              </section>

              <section className="liq-cards-block">
                <h2>¿Está cara o barata?</h2>
                {valuation && percentile != null ? (
                  <>
                    <p className="mac-verdict">
                      {valuation.label} <span>· {share(percentile)} en la escala</span>
                    </p>
                    <div className="mac-scale" aria-hidden="true">
                      <i style={{ left: percentile + "%" }} />
                    </div>
                    <div className="mac-scale-ends" aria-hidden="true">
                      <span>Infravaluada</span>
                      <span>Sobrevaluada</span>
                    </div>
                    <p className="liq-note">
                      {valuation.blurb} La escala promedia las dos primeras tarjetas: 0% sería lo más barato que estuvo y
                      100%, lo más caro. Con la bolsa cara, lo habitual fue ganar menos en los 10 años siguientes; no dice cuándo va a bajar.
                    </p>
                  </>
                ) : (
                  <p className="liq-note">No pude calcular la valuación.</p>
                )}
                <div className="liq-grid mac-cards">
                  {data.indicators.map((indicator) => (
                    <IndicatorCard key={indicator.key} indicator={indicator} />
                  ))}
                </div>
              </section>

              <section className="liq-agenda">
                <h2>Si corrige, qué precios mirar</h2>
                <p className="liq-note">S&amp;P 500 hoy: {formatPrice(data.market.price, 0)}. Con las ganancias y la economía de hoy.</p>
                <table className="idx-stats mac-levels">
                  <thead>
                    <tr>
                      <td />
                      <th scope="col">S&amp;P 500</th>
                      <th scope="col">Desde hoy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.market.levels.map((level) => (
                      <tr key={level.label}>
                        <th scope="row">{level.label}</th>
                        <td>{formatPrice(level.price, 0)}</td>
                        <td>{formatPct(level.change * 100, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="liq-note">Son referencias, no un pronóstico: puede que no lleguen.</p>
                <p className="liq-blurb">{WAITING_NOTE}</p>
              </section>
            </>
          ) : null}

          <StockValuation />

          <section className="liq-cards-block">
            <h2>Las cuatro indicaciones</h2>
            <div className="liq-grid mac-actions">
              {ACTIONS.map((item) => (
                <article
                  key={item.key}
                  className={`liq-card mac-action mac-${item.key}`}
                  aria-current={item.key === action?.key ? "true" : undefined}
                >
                  <h3>
                    {item.label}
                    {item.key === action?.key ? <span>Hoy</span> : null}
                  </h3>
                  <p className="crash-note">{item.when}</p>
                  <dl className="idx-facts">
                    <div>
                      <dt>Arriba al año</dt>
                      <dd>{share(item.history.up1y)}</dd>
                    </div>
                    <div>
                      <dt>Arriba a 3 años</dt>
                      <dd>{share(item.history.up3y)}</dd>
                    </div>
                    <div>
                      <dt>Año malo</dt>
                      <dd>{formatPct(item.history.bad1y, 0)}</dd>
                    </div>
                  </dl>
                  <p className="liq-hint">Visto en {item.history.episodes} momentos distintos.</p>
                </article>
              ))}
            </div>
            <p className="liq-note">
              S&amp;P 500 desde 1970. Entrando en cualquier momento, estaba arriba 76% de las veces al año y 83% a 3 años.
              “Año malo”: uno de cada diez terminó así o peor.
            </p>
            <p className="liq-blurb">{WAIT_LIMIT_NOTE}</p>
          </section>

          <p className="liq-disclaimer">{MACRO_DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}
