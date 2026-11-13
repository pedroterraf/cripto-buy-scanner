"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkline } from "@/components/Sparkline";
import { DESKTOP_MIN_PX } from "@/lib/constants";
import { CRASH_COLORS, CRASH_DISCLAIMER, CRASH_PERIODS, CRASH_TIMING } from "@/lib/crash-config";
import {
  drawDualChart,
  type ChartBand,
  type DualChartHandle,
  type DualLine,
} from "@/lib/draw-dual-chart";
import { formatShortDate } from "@/lib/format";
import type { CrashState } from "@/lib/use-crash";
import type { CrashIndicator, CrashPrediction, CrashWindow, RegimeRule } from "@/lib/types";

const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧"];

const LEAD_RANGES = [
  { key: "10a", label: "10A", years: 10 },
  { key: "all", label: "Todo", years: null },
] as const;

type LeadRange = (typeof LEAD_RANGES)[number]["key"];

const NO_BANDS: ChartBand[] = [];

const crashBands: ChartBand[] = CRASH_PERIODS.map((period) => ({
  from: period.from,
  to: period.to,
  color: CRASH_COLORS.crashBand,
}));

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

function windowLead(estimate: CrashWindow): string {
  switch (estimate.phase) {
    case "antes":
      return estimate.monthsToStart === 1
        ? "Falta 1 mes para que se abra la ventana."
        : "Faltan ~" + estimate.monthsToStart + " meses para que se abra la ventana.";
    case "dentro":
      return "Estamos dentro de la ventana estimada.";
    case "despues":
      return "La ventana estimada ya pasó: revisar los supuestos en lib/crash-config.ts.";
    case "sin-datos":
      return "No hay datos suficientes para ubicar la ventana.";
  }
}

function predictionLead(prediction: CrashPrediction): string {
  if (!prediction.date) return prediction.detail;
  const { min, max } = CRASH_TIMING.turnLeadMonths;
  const range = " Rango " + min + "–" + max + " meses después del giro: " + prediction.range + ".";
  switch (prediction.phase) {
    case "antes":
      return (
        (prediction.monthsTo === 1
          ? "Falta 1 mes para la fecha central."
          : "Faltan ~" + prediction.monthsTo + " meses para la fecha central.") + range
      );
    case "dentro":
      return "Estamos dentro del rango estimado." + range;
    case "despues":
      return "El rango ya pasó sin crash: el spread tiene que volver a girar para dar una fecha nueva." + range;
    case "sin-datos":
      return prediction.detail;
  }
}

function fitLine(prediction: CrashPrediction): string | null {
  const fit = prediction.correlation;
  if (!fit) return null;
  const r = (value: number) => value.toLocaleString("es-AR", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const rule =
    fit.ruleR == null ? "" : "A " + fit.ruleMonths + " meses la correlación da r = " + r(fit.ruleR) + "; ";
  return (
    "Recalculado con los datos de hoy (1990 → último dato). " +
    rule +
    "el mejor ajuste es a " +
    fit.bestMonths +
    " meses (r = " +
    r(fit.bestR) +
    "). Marca el momento, no el tamaño."
  );
}

/**
 * `bad` = cumplirse es mala noticia (aceleradores, la divergencia);
 * si no, cumplirse compra tiempo (retrasadores).
 */
function CrashRule({ rule, bad }: { rule: RegimeRule; bad: boolean }) {
  const state = rule.met == null ? "unknown" : rule.met ? (bad ? "bad" : "good") : "unmet";
  const mark = rule.met == null ? "—" : rule.met ? "✓" : "✗";
  return (
    <li className={`rule crash-rule-${state}`}>
      <span className="rule-mark" aria-hidden="true">
        {mark}
      </span>
      <span className="rule-label">{rule.label}</span>
      <span className="rule-detail">{rule.detail}</span>
    </li>
  );
}

function IndicatorCard({ indicator, index }: { indicator: CrashIndicator; index: number }) {
  return (
    <article className={`liq-card crash-card crash-${indicator.status}`}>
      <header className="liq-card-head">
        <h3>
          <span className="crash-num" aria-hidden="true">
            {CIRCLED[index] ?? ""}
          </span>{" "}
          {indicator.label}
        </h3>
        <span className="liq-date">
          {indicator.error ? "sin datos" : indicator.date ? formatShortDate(indicator.date) : "—"}
        </span>
      </header>

      <div className="crash-value-row">
        <p className="liq-value">{indicator.value}</p>
        <span className="crash-status">{indicator.statusLabel}</span>
      </div>

      {indicator.error ? (
        <p className="liq-off-note">{indicator.error}</p>
      ) : (
        <>
          <Sparkline points={indicator.spark} inverted={indicator.inverted} />
          <p className="crash-note">{indicator.note}</p>
          {indicator.history ? <p className="liq-hint">{indicator.history}</p> : null}
        </>
      )}

      <p className="liq-source">
        {indicator.source}
        {indicator.manual ? " · editar en lib/crash-config.ts" : ""}
      </p>
    </article>
  );
}

interface DualChartProps {
  left: DualLine | null;
  right: DualLine | null;
  bands: ChartBand[];
  desktop: boolean;
  testId: string;
}

function DualChart({ left, right, bands, desktop, testId }: DualChartProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<DualChartHandle | null>(null);
  const ready = Boolean(left && right && left.points.length > 1 && right.points.length > 1);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !ready || !left || !right) return;

    let cancelled = false;
    const waitForSize = () =>
      new Promise<void>((resolve) => {
        if (host.clientWidth > 8 && host.clientHeight > 40) {
          resolve();
          return;
        }
        const observer = new ResizeObserver(() => {
          if (host.clientWidth > 8 && host.clientHeight > 40) {
            observer.disconnect();
            resolve();
          }
        });
        observer.observe(host);
        window.setTimeout(() => {
          observer.disconnect();
          resolve();
        }, 1200);
      });

    void waitForSize().then(() => {
      if (cancelled) return;
      handleRef.current?.chart.remove();
      handleRef.current = drawDualChart(host, left, right, !desktop, bands);
    });

    return () => {
      cancelled = true;
      handleRef.current?.chart.remove();
      handleRef.current = null;
      host.replaceChildren();
    };
  }, [left, right, bands, ready, desktop]);

  return (
    <div className="liq-chart-stage">
      {ready ? null : <p className="chart-loading">Cargando series…</p>}
      <div className="chart-host" ref={hostRef} data-testid={testId} />
    </div>
  );
}

interface CrashViewProps {
  /** Lo trae el shell: así cada escaneo de precios refresca también estos datos. */
  crash: CrashState;
}

export function CrashView({ crash }: CrashViewProps) {
  const { data, loading, error, reload } = crash;
  const desktop = useDesktop();
  type ChartSpec = { left: DualLine; right: DualLine; bands: ChartBand[] };
  const [rateChart, setRateChart] = useState<ChartSpec | null>(null);
  const [leadChart, setLeadChart] = useState<ChartSpec | null>(null);
  const [leadRange, setLeadRange] = useState<LeadRange>("10a");

  // Las líneas se rearman solo cuando llega un payload nuevo, no en cada render.
  useEffect(() => {
    if (!data) return;
    const { charts } = data;
    setRateChart({
      left: {
        points: charts.sp500,
        color: CRASH_COLORS.sp500,
        title: "S&P 500",
        precision: 0,
        log: true,
      },
      right: {
        points: charts.aaa,
        color: CRASH_COLORS.aaa,
        title: "Tasa AAA (inv.)",
        precision: 2,
        invert: true,
      },
      bands: crashBands,
    });
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const { charts } = data;
    const years = LEAD_RANGES.find((option) => option.key === leadRange)?.years ?? null;
    const from = years == null ? "" : String(new Date().getUTCFullYear() - years) + "-01-01";
    const spreadPoints = charts.spreadLead.filter((point) => point.date >= from);
    const today = spreadPoints.filter((point) => point.date <= charts.projectedFrom).pop();
    const { prediction } = data;
    const markers = [
      ...(today ? [{ date: today.date, text: "hoy", color: CRASH_COLORS.sp500 }] : []),
      ...(prediction.date
        ? [{ date: prediction.date, text: prediction.label, color: CRASH_COLORS.marker }]
        : []),
    ];
    const bands: ChartBand[] = [...crashBands];
    if (prediction.rangeStart && prediction.rangeEnd) {
      bands.push({
        from: prediction.rangeStart,
        to: prediction.rangeEnd,
        color: CRASH_COLORS.projectionBand,
      });
    }
    setLeadChart({
      left: {
        points: charts.profitsYoy.filter((point) => point.date >= from),
        color: CRASH_COLORS.profitsUp,
        upColor: CRASH_COLORS.profitsUp,
        downColor: CRASH_COLORS.profitsDown,
        kind: "histogram",
        title: "Beneficios a/a %",
        precision: 0,
      },
      right: {
        points: spreadPoints,
        color: CRASH_COLORS.spread,
        title: "Spread +18m",
        precision: 2,
        projectedFrom: charts.projectedFrom,
        projectedColor: CRASH_COLORS.projected,
        markers,
      },
      bands,
    });
  }, [data, leadRange]);

  const stamp = data
    ? "Actualizado " +
      new Date(data.generatedAt).toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : loading
      ? "Cargando…"
      : "Sin datos";

  const crashWindow = data?.window ?? null;
  const prediction = data?.prediction ?? null;
  const alerts = data?.indicators.filter((item) => item.status === "alerta").length ?? 0;
  const firing = data?.accelerators.filter((rule) => rule.met).length ?? 0;
  const holding = data?.delayers.filter((rule) => rule.met).length ?? 0;

  return (
    <div className="project-view">
      <header className="topbar">
        <div>
          <h1>The Big Crash</h1>
          <div className="stamp">{stamp}</div>
        </div>
        <button
          className={`scan${loading ? " scanning" : ""}`}
          type="button"
          disabled={loading}
          aria-busy={loading}
          onClick={() => void reload()}
        >
          <span className="scan-label">Actualizar</span>
          <span className="scan-loader" aria-hidden="true" />
        </button>
      </header>

      <div className="liq-scroll">
        <div className="liq-body">
          {error ? <p className="err">{error}</p> : null}
          {data?.failed.length ? (
            <p className="liq-note liq-off-note">Sin datos de: {data.failed.join(", ")}</p>
          ) : null}

          {crashWindow ? (
            <section className={`liq-regime crash-window crash-phase-${crashWindow.phase}`} aria-live="polite">
              <div className="liq-regime-head">
                <div>
                  <span className="liq-kicker">Predicción · cuándo explotaría</span>
                  <h2 className="crash-date">{prediction?.label ?? "—"}</h2>
                </div>
                <div className="crash-tally" aria-label="Resumen">
                  <span>
                    <b>{alerts}</b> alertas
                  </span>
                  <span>
                    <b>{firing}</b> aceleran
                  </span>
                  <span>
                    <b>{holding}</b> atrasan
                  </span>
                </div>
              </div>
              {prediction ? (
                <>
                  <p className="liq-blurb">{predictionLead(prediction)}</p>
                  {prediction.date ? <p className="crash-note crash-detail">{prediction.detail}</p> : null}
                  {fitLine(prediction) ? <p className="liq-note">{fitLine(prediction)}</p> : null}
                </>
              ) : null}

              <div className="crash-combined">
                <span className="liq-kicker">Ventana combinada de los métodos</span>
                <b>{crashWindow.label}</b>
                <span className="liq-note">
                  {windowLead(crashWindow)}
                  {crashWindow.range ? " Rango: " + crashWindow.range + "." : ""}
                </span>
              </div>

              <ul className="liq-rules">
                {data ? <CrashRule rule={data.divergence} bad /> : null}
              </ul>

              <h3 className="liq-subhead">Cómo se calcula</h3>
              <ol className="crash-methods">
                {(data?.methods ?? []).map((method) => (
                  <li key={method.title}>
                    <div className="crash-method-head">
                      <b>{method.title}</b>
                      <span>{method.range}</span>
                    </div>
                    <p>{method.detail}</p>
                  </li>
                ))}
              </ol>

              <div className="crash-factors">
                <div>
                  <h3 className="liq-subhead">Lo adelanta</h3>
                  <ul className="liq-rules">
                    {(data?.accelerators ?? []).map((rule) => (
                      <CrashRule key={rule.label} rule={rule} bad />
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="liq-subhead">Lo atrasa</h3>
                  <ul className="liq-rules">
                    {(data?.delayers ?? []).map((rule) => (
                      <CrashRule key={rule.label} rule={rule} bad={false} />
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ) : null}

          <section className="liq-cards-block">
            <h2>Señales</h2>
            <div className="liq-grid">
              {(data?.indicators ?? []).map((indicator, index) => (
                <IndicatorCard key={indicator.key} indicator={indicator} index={index} />
              ))}
            </div>
            {!data && !error ? <p className="liq-note">Cargando indicadores…</p> : null}
          </section>

          <section className="liq-chart-block">
            <div className="liq-chart-head">
              <div>
                <h2>Las tasas suben, la bolsa también… hasta que se rompe</h2>
                <p className="liq-note">
                  La tasa AAA va invertida: cuando la línea baja, la tasa sube. S&amp;P 500
                  semanal en escala logarítmica (FRED publica solo los últimos 10 años).
                </p>
              </div>
            </div>
            <div className="liq-legend">
              <span className="legend-sp">S&amp;P 500 (izq.)</span>
              <span className="legend-aaa">Tasa AAA invertida (der.)</span>
            </div>
            <DualChart
              left={rateChart?.left ?? null}
              right={rateChart?.right ?? null}
              bands={rateChart?.bands ?? NO_BANDS}
              desktop={desktop}
              testId="crash-rate-chart"
            />
          </section>

          <section className="liq-chart-block">
            <div className="liq-chart-head">
              <div>
                <h2>Ganancias corporativas vs bono corporativo a 10 años</h2>
                <p className="liq-note">
                  Spread bono corporativo 10a − Tesoro 2a, corrido 18 meses hacia adelante,
                  contra los beneficios interanuales (barras). El tramo punteado es lo que el
                  spread ya anticipa; la franja rosa es el rango de la predicción y las rojas,
                  los crashes pasados.
                </p>
              </div>
              <div className="tf-switch" role="group" aria-label="Rango del gráfico">
                {LEAD_RANGES.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={leadRange === option.key}
                    onClick={() => setLeadRange(option.key)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="liq-legend">
              <span className="legend-profits">Beneficios a/a % (izq.)</span>
              <span className="legend-crash">Crashes</span>
              <span className="legend-spread">Spread +18 meses, pp (der.)</span>
              <span className="legend-projected">Proyección</span>
              <span className="legend-range">Rango predicción</span>
            </div>
            <DualChart
              left={leadChart?.left ?? null}
              right={leadChart?.right ?? null}
              bands={leadChart?.bands ?? NO_BANDS}
              desktop={desktop}
              testId="crash-lead-chart"
            />
          </section>

          <p className="liq-disclaimer">{CRASH_DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}
