"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CycleGauges } from "@/components/CycleGauges";
import { DESKTOP_MIN_PX } from "@/lib/constants";
import { CYCLE_PHASES } from "@/lib/cycle-config";
import {
  buildSignals,
  buildSteps,
  buildVerdict,
  liveMvrv,
  windowLabel,
  type CycleSignal,
  type CycleStep,
} from "@/lib/cycle-signals";
import { drawPlanChart, type PlanChartHandle } from "@/lib/draw-chart";
import { formatPrice } from "@/lib/format";
import { crossEvents, smaLine } from "@/lib/sma";
import type { CrashState } from "@/lib/use-crash";
import type { CycleState } from "@/lib/use-cycle";
import type { LiquidityState } from "@/lib/use-liquidity";
import type { TokenPlan } from "@/lib/types";

const ACTION_LABEL: Record<CycleStep["action"], string> = {
  comprar: "Comprar",
  esperar: "Esperar",
  mantener: "Mantener",
  vender: "Vender",
};

function shortDate(iso: string): string {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("es-AR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

function times(value: number): string {
  return formatPrice(value, 2).replace(/0$/, "") + "×";
}

const TONE_MARK: Record<CycleSignal["tone"], string> = {
  buy: "▲",
  sell: "▼",
  neutral: "–",
  unknown: "?",
};

function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(`(min-width: ${DESKTOP_MIN_PX}px)`);
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return desktop;
}

interface CycleViewProps {
  cycle: CycleState;
  liquidity: LiquidityState;
  crash: CrashState;
}

export function CycleView({ cycle, liquidity, crash }: CycleViewProps) {
  const desktop = useDesktop();
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<PlanChartHandle | null>(null);
  const { model, overlay, btcWeekly, history } = cycle;
  const today = new Date().toISOString().slice(0, 10);

  const signals = useMemo(
    () => (model ? buildSignals(model, liquidity.data, crash.data, today, history) : []),
    [model, liquidity.data, crash.data, today, history],
  );
  const verdict = useMemo(() => (model ? buildVerdict(model, signals) : null), [model, signals]);
  const steps = useMemo(
    () => (model ? buildSteps(model, today, history) : []),
    [model, today, history],
  );
  const realized = model ? liveMvrv(model, history) : null;

  // BTC semanal con las fases, el piso estimado como zona, el precio realizado
  // como línea y el techo estimado como TPs.
  const realizedPrice = realized ? Math.round(realized.realizedPrice) : null;
  const plan = useMemo<TokenPlan | null>(() => {
    if (!model) return null;
    const { low, high } = model.next.topPrice;
    return {
      ticker: "BTC",
      symbol: "BTCUSDT",
      digits: 0,
      invalidation: null,
      zones: [
        {
          label: "Piso est.",
          low: Math.round(model.bottomPrice.low),
          high: Math.round(model.bottomPrice.high),
          pct: 100,
        },
        ...(realizedPrice ? [{ label: "Realizado", low: realizedPrice, high: realizedPrice, pct: 0 }] : []),
      ],
      tps: [
        { label: "TP1", price: Math.round(low) },
        { label: "TP2", price: Math.round((low + high) / 2) },
        { label: "TP3", price: Math.round(high) },
      ],
      note: "",
      cycleFit: 5,
    };
  }, [model, realizedPrice]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !plan || !btcWeekly?.length || !overlay) return;
    const cross = crossEvents(smaLine(btcWeekly, 50), smaLine(btcWeekly, 200));
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      handleRef.current?.chart.remove();
      handleRef.current = drawPlanChart(host, plan, btcWeekly, cross, "weekly", overlay);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      handleRef.current?.chart.remove();
      handleRef.current = null;
      host.replaceChildren();
    };
  }, [plan, btcWeekly, overlay, desktop]);

  const phase = model?.current ? CYCLE_PHASES[model.current.key] : null;

  return (
    <div className="project-view">
      <header className="topbar">
        <div>
          <h1>Ciclo</h1>
          <div className="stamp">
            {cycle.loading ? "Cargando…" : model ? "Halving de BTC + liquidez + crash" : "Sin datos"}
          </div>
        </div>
        <button
          className={`scan${cycle.loading ? " scanning" : ""}`}
          type="button"
          disabled={cycle.loading}
          aria-busy={cycle.loading}
          onClick={() => {
            void cycle.reload();
            void liquidity.reload();
            void crash.reload();
          }}
        >
          <span className="scan-label">Actualizar</span>
          <span className="scan-loader" aria-hidden="true" />
        </button>
      </header>

      <div className="liq-scroll">
        <div className="liq-body">
          {cycle.error ? <p className="err">{cycle.error}</p> : null}

          {model && verdict ? (
            <section className={`cyc-verdict cyc-${verdict.action}`} aria-live="polite">
              <span className="liq-kicker">Qué marca hoy</span>
              <h2>{verdict.title}</h2>
              <p className="liq-blurb">{verdict.summary}</p>
              <p className="cyc-phase">
                Fase: <b style={{ color: phase?.color }}>{phase?.label ?? "—"}</b>
                {model.current
                  ? " · día " + model.current.daysIn + (model.current.projected ? " (estimado)" : "")
                  : ""}
                {" · "}
                <span className="tone-up">{verdict.buyCount} a favor de comprar</span>
                {" · "}
                <span className="tone-down">{verdict.sellCount} a favor de vender</span>
              </p>
            </section>
          ) : null}

          {signals.length ? (
            <section className="liq-tsy">
              <h2>Señales que coinciden</h2>
              <ul className="cyc-signals">
                {signals.map((signal) => (
                  <li key={signal.key} className={`cyc-signal cyc-tone-${signal.tone}`}>
                    <span className="cyc-mark" aria-hidden="true">
                      {TONE_MARK[signal.tone]}
                    </span>
                    <span className="cyc-signal-label">{signal.label}</span>
                    <b className="cyc-signal-value">{signal.value}</b>
                    <span className="cyc-signal-detail">{signal.detail}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {model && history && (history.mvrv || history.fearGreed) ? (
            <section className="liq-tsy">
              <h2>On-chain y sentimiento</h2>
              <p className="liq-note">
                Dónde está hoy cada medidor contra lo que marcó en los techos y pisos de los ciclos
                anteriores.
              </p>
              <CycleGauges model={model} history={history} />
            </section>
          ) : null}

          {steps.length ? (
            <section className="liq-tsy">
              <h2>Hoja de ruta estimada</h2>
              <p className="liq-note">
                {model?.source === "datos"
                  ? "Sale de medir sobre el precio diario los ciclos " +
                    model.history.map((row) => row.halving.slice(0, 4)).join(", ") +
                    " desde su halving."
                  : "Sale de los ciclos 2016, 2020 y 2024 (fechas de respaldo: no llegó la historia medida)."}{" "}
                Próximo halving{" "}
                <b>{model ? windowLabel(model.nextHalving, model.nextHalving) : "—"}</b>
                {model?.blocksLeft != null
                  ? " (faltan " + formatPrice(model.blocksLeft, 0) + " bloques)"
                  : " (fecha de respaldo)"}
                .
              </p>
              <ol className="cyc-steps">
                {steps.map((step) => (
                  <li key={step.key} className={`cyc-step cyc-step-${step.action} cyc-when-${step.when}`}>
                    <span className="cyc-step-tag">{ACTION_LABEL[step.action]}</span>
                    <div className="cyc-step-main">
                      <b>
                        {step.title}
                        {step.when === "ahora" ? <em>ahora</em> : null}
                      </b>
                      <span className="cyc-step-when">
                        {windowLabel(step.window.from, step.window.to)}
                        {step.price ? " · " + step.price : ""}
                      </span>
                      <span className="cyc-step-note">{step.note}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section className="liq-chart-block">
            <div className="liq-chart-head">
              <div>
                <h2>BTC semanal y fases del halving</h2>
                <p className="liq-note">
                  Cajas punteadas = proyección. Zona dorada = piso estimado
                  {realizedPrice ? "; Realizado = precio realizado (MVRV 1)" : ""}; TP1–TP3 = techo
                  estimado ({model ? times(model.ranges.topMultiple.low) : "—"} a{" "}
                  {model ? times(model.ranges.topMultiple.high) : "—"} el anterior).
                </p>
              </div>
            </div>
            <div className="liq-legend cyc-legend">
              {Object.entries(CYCLE_PHASES).map(([key, item]) => (
                <span key={key} style={{ color: item.color }}>
                  {item.short}
                </span>
              ))}
            </div>
            <div className="liq-chart-stage">
              {!btcWeekly ? <p className="chart-loading">Cargando BTC…</p> : null}
              <div className="chart-host" ref={hostRef} data-testid="cycle-chart-host" />
            </div>
          </section>

          {model ? (
            <section className="liq-tsy">
              <h2>Cómo se calcula</h2>
              <p className="liq-note">
                Días desde cada halving hasta cada hito
                {model.source === "datos" ? ", medidos sobre el cierre diario" : ""}. El ciclo que
                viene se proyecta con el promedio (y el rango) de estos.
              </p>
              <div className="table-wrap">
                <table className="val-table">
                  <thead>
                    <tr>
                      <th>Halving</th>
                      <th>Rally</th>
                      <th>Máx. pre</th>
                      <th>Ruptura ATH</th>
                      <th>Techo</th>
                      <th>Bear</th>
                      <th>Caída</th>
                      <th>MVRV techo / piso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.history.map((row) => (
                      <tr key={row.halving}>
                        <td>{row.halving.slice(0, 4)}</td>
                        <td>
                          {row.rallyStart} d<small>{shortDate(row.dates.rallyStart)}</small>
                        </td>
                        <td>
                          {row.preHigh} d<small>{shortDate(row.dates.preHigh)}</small>
                        </td>
                        <td>
                          +{row.breakout} d<small>{shortDate(row.dates.breakout)}</small>
                        </td>
                        <td>
                          +{row.top} d
                          <small>
                            {shortDate(row.dates.top)} · {formatPrice(row.topPrice, 0)}
                          </small>
                        </td>
                        <td>
                          {row.bear == null ? "en curso" : row.bear + " d"}
                          {row.dates.bottom ? <small>{shortDate(row.dates.bottom)}</small> : null}
                        </td>
                        <td>{row.drawdown == null ? "—" : "−" + Math.round(row.drawdown * 100) + " %"}</td>
                        <td>
                          {row.topMvrv == null ? "—" : formatPrice(row.topMvrv, 2)} /{" "}
                          {row.bottomMvrv == null ? "—" : formatPrice(row.bottomMvrv, 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="liq-note">
                Bear: {model.ranges.bearDays.min} a {model.ranges.bearDays.max} días (todos los
                ciclos cerrados, 2013 incluido). Caída del próximo piso: −
                {Math.round(model.ranges.drawdown.shallow * 100)} % a −
                {Math.round(model.ranges.drawdown.deep * 100)} % (de seguir la tendencia a repetir
                la última). Techo: {times(model.ranges.topMultiple.low)} a{" "}
                {times(model.ranges.topMultiple.high)} el anterior.
              </p>
              <p className="liq-source">
                {model.source === "datos"
                  ? "Precio diario y MVRV: Coin Metrics (desde 2010" +
                    (history?.asOf ? ", último dato " + history.asOf : "") +
                    "). Miedo y codicia: alternative.me (desde 2018). "
                  : "Sin la historia medida (Coin Metrics no respondió): fechas de respaldo cargadas a mano. "}
                Techo del ciclo actual leído de Binance: {formatPrice(model.top.price, 0)} (
                {model.top.date}). El halving se estima con la altura de bloque (mempool.space) a
                10 minutos por bloque. Cuatro ciclos son pocos datos: son rangos de referencia,
                no fechas. No es asesoramiento financiero.
              </p>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
