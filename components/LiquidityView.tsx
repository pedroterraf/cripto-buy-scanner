"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchKlines } from "@/lib/binance";
import { DESKTOP_MIN_PX, WEEKLY_KLINE_LIMIT } from "@/lib/constants";
import { drawLiquidityChart, type LiquidityChartHandle } from "@/lib/draw-liquidity-chart";
import type { LiquidityState } from "@/lib/use-liquidity";
import type { LiquidityAlertState } from "@/lib/use-liquidity-alert";
import {
  FED_RELEASE_NOTE,
  FOMC_MEETINGS,
  LIQUIDITY_DISCLAIMER,
  LIQUIDITY_RANGES,
  type LiquidityRangeKey,
} from "@/lib/liquidity-config";
import {
  formatBasisPoints,
  formatDeltaUsdB,
  formatIndexLevel,
  formatPct,
  formatPctLevel,
  formatShortDate,
  formatUsdBillions,
} from "@/lib/format";
import type {
  Candle,
  LiquidityChange,
  LiquidityMetric,
  RegimeRule,
  SeriesPoint,
} from "@/lib/types";

const DAY_MS = 86_400_000;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Próximo jueves (o el de hoy si hoy es jueves): es cuando sale el H.4.1. */
function nextThursdayIso(): string {
  const now = new Date();
  const utc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const weekday = new Date(utc).getUTCDay();
  const ahead = (4 - weekday + 7) % 7;
  return new Date(utc + ahead * DAY_MS).toISOString().slice(0, 10);
}

/** "8-9 de diciembre" o "30 de abril - 1 de mayo" cuando cruza de mes. */
function meetingRange(start: string, end: string): string {
  const from = new Date(start + "T00:00:00Z");
  const to = new Date(end + "T00:00:00Z");
  const month = (date: Date) =>
    date.toLocaleDateString("es-AR", { month: "long", timeZone: "UTC" });
  const day = (date: Date) => String(date.getUTCDate());
  if (from.getUTCMonth() === to.getUTCMonth()) {
    return day(from) + "–" + day(to) + " de " + month(to);
  }
  return day(from) + " de " + month(from) + " – " + day(to) + " de " + month(to);
}

function formatValue(metric: LiquidityMetric): string {
  if (metric.value == null) return "—";
  switch (metric.unit) {
    case "usd-b":
      return formatUsdBillions(metric.value);
    case "pct":
      return formatPctLevel(metric.value);
    case "bp":
      return formatBasisPoints(metric.value);
    case "index":
      return formatIndexLevel(metric.value);
  }
}

function formatAbs(change: LiquidityChange): string | null {
  if (change.abs == null) return null;
  switch (change.absUnit) {
    case "usd-b":
      return formatDeltaUsdB(change.abs);
    case "bp":
      return formatBasisPoints(change.abs);
    case "pct":
      return formatPct(change.abs);
    case "index":
      return (change.abs > 0 ? "+" : "") + formatIndexLevel(change.abs);
  }
}

/** Dirección visible del cambio, ya corregida para los indicadores invertidos. */
function toneOf(value: number | null, inverted: boolean): "up" | "down" | "flat" {
  if (value == null || value === 0) return "flat";
  const good = inverted ? value < 0 : value > 0;
  return good ? "up" : "down";
}

function arrowOf(value: number | null): string {
  if (value == null || value === 0) return "→";
  return value > 0 ? "↑" : "↓";
}

function Sparkline({ points, inverted }: { points: SeriesPoint[]; inverted: boolean }) {
  if (points.length < 2) return null;
  const values = points.map((point) => point.value);
  const tone = toneOf(values[values.length - 1] - values[0], inverted);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = 100 / (points.length - 1);
  const path = values
    .map((value, index) => {
      const x = (index * step).toFixed(2);
      const y = (26 - ((value - min) / span) * 24).toFixed(2);
      return (index === 0 ? "M" : "L") + x + " " + y;
    })
    .join(" ");

  return (
    <svg
      className={`spark spark-${tone}`}
      viewBox="0 0 100 28"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MetricCard({ metric }: { metric: LiquidityMetric }) {
  return (
    <article className={`liq-card${metric.error ? " liq-card-off" : ""}`}>
      <header className="liq-card-head">
        <h3>{metric.label}</h3>
        <span className="liq-date">
          {metric.error ? "sin datos" : metric.date ? formatShortDate(metric.date) : "—"}
        </span>
      </header>

      <p className="liq-value">{metric.error ? "—" : formatValue(metric)}</p>

      {metric.error ? (
        <p className="liq-off-note">{metric.error}</p>
      ) : (
        <>
          <Sparkline points={metric.spark} inverted={metric.inverted} />
          <ul className="liq-changes">
            {metric.changes.map((change) => {
              const value = change.abs ?? change.pct;
              const changeTone = toneOf(value, metric.inverted);
              const abs = formatAbs(change);
              return (
                <li key={change.label}>
                  <b>{change.label}</b>
                  <span className={`tone-${changeTone}`}>
                    <span aria-hidden="true">{arrowOf(value)}</span>{" "}
                    {abs ?? (change.pct != null ? formatPct(change.pct) : "—")}
                    {abs && change.pct != null && Math.abs(change.pct) < 999 ? (
                      <small> ({formatPct(change.pct)})</small>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="liq-hint">{metric.hint}</p>
      <p className="liq-source">{metric.source}</p>
    </article>
  );
}

function RuleRow({ rule }: { rule: RegimeRule }) {
  const state = rule.met == null ? "unknown" : rule.met ? "met" : "unmet";
  const mark = rule.met == null ? "—" : rule.met ? "✓" : "✗";
  return (
    <li className={`rule rule-${state}`}>
      <span className="rule-mark" aria-hidden="true">
        {mark}
      </span>
      <span className="rule-label">{rule.label}</span>
      <span className="rule-detail">{rule.detail}</span>
    </li>
  );
}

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

interface LiquidityViewProps {
  /** Lo trae el shell: así cada escaneo de precios refresca también estos datos. */
  liquidity: LiquidityState;
  alert: LiquidityAlertState;
}

export function LiquidityView({ liquidity, alert }: LiquidityViewProps) {
  const { data, loading, error, reload } = liquidity;
  const desktop = useDesktop();
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<LiquidityChartHandle | null>(null);
  const [btc, setBtc] = useState<Candle[] | null>(null);
  const [range, setRange] = useState<LiquidityRangeKey>("3a");
  const [btcError, setBtcError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadBtc() {
      try {
        const candles = await fetchKlines("BTCUSDT", "1w", WEEKLY_KLINE_LIMIT);
        if (!cancelled) setBtc(candles);
      } catch (caught) {
        if (cancelled) return;
        const message = caught instanceof Error ? caught.message : "red";
        setBtcError(message);
      }
    }
    void loadBtc();
    return () => {
      cancelled = true;
    };
  }, []);

  const net = data?.netLiquidity ?? null;

  const windowed = useMemo(() => {
    if (!net || !btc) return null;
    const option = LIQUIDITY_RANGES.find((item) => item.key === range);
    const start =
      option?.years == null
        ? net[0]?.date ?? "2019-01-01"
        : new Date(Date.now() - option.years * 365 * DAY_MS).toISOString().slice(0, 10);
    const netWindow = net.filter((point) => point.date >= start);
    const btcWindow = btc.filter((candle) => candle.time >= start);
    if (netWindow.length < 2 || btcWindow.length < 2) return null;
    return { net: netWindow, btc: btcWindow };
  }, [net, btc, range]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !windowed) {
      handleRef.current?.chart.remove();
      handleRef.current = null;
      hostRef.current?.replaceChildren();
      return;
    }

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
      host.replaceChildren();
      handleRef.current = drawLiquidityChart(host, windowed.net, windowed.btc, !desktop);
    });

    return () => {
      cancelled = true;
      handleRef.current?.chart.remove();
      handleRef.current = null;
      host.replaceChildren();
    };
  }, [windowed, desktop]);

  const upcoming = useMemo(() => {
    const today = todayIso();
    return FOMC_MEETINGS.filter((meeting) => meeting.end >= today).slice(0, 5);
  }, []);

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

  const regime = data?.regime ?? null;

  return (
    <div className="project-view">
      <header className="topbar">
        <div>
          <h1>Liquidez</h1>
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

          {regime ? (
            <section className={`liq-regime regime-${regime.key}`} aria-live="polite">
              <div className="liq-regime-head">
                <div>
                  <span className="liq-kicker">Régimen de liquidez</span>
                  <h2>{regime.label}</h2>
                </div>
                {regime.stressActive ? (
                  <span className="liq-badge">Estrés de mercado</span>
                ) : null}
              </div>
              <p className="liq-blurb">{regime.blurb}</p>
              <ul className="liq-rules">
                {regime.rules.map((rule) => (
                  <RuleRow key={rule.label} rule={rule} />
                ))}
              </ul>
              <h3 className="liq-subhead">Estrés de mercado</h3>
              <p className="liq-note">Suele encenderse antes de un QE.</p>
              <ul className="liq-rules">
                {regime.stressRules.map((rule) => (
                  <RuleRow key={rule.label} rule={rule} />
                ))}
              </ul>
            </section>
          ) : null}

          <section className="liq-chart-block">
            <div className="liq-chart-head">
              <div>
                <h2>Liquidez neta vs BTC</h2>
                <p className="liq-note">
                  Liquidez a la derecha en miles de millones, BTC semanal a la izquierda
                  en escala logarítmica.
                </p>
              </div>
              <div className="tf-switch" role="group" aria-label="Rango del gráfico">
                {LIQUIDITY_RANGES.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={range === option.key}
                    onClick={() => setRange(option.key)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="liq-legend">
              <span className="legend-net">Liquidez neta</span>
              <span className="legend-btc">BTC</span>
            </div>
            <div className="liq-chart-stage">
              {data?.netLiquidityError ? (
                <p className="chart-error">{data.netLiquidityError}</p>
              ) : btcError ? (
                <p className="chart-error">BTC: {btcError}</p>
              ) : !windowed ? (
                <p className="chart-loading">Cargando series…</p>
              ) : null}
              <div className="chart-host" ref={hostRef} data-testid="liq-chart-host" />
            </div>
          </section>

          <section className="liq-cards-block">
            <h2>Indicadores</h2>
            <div className="liq-grid">
              {(data?.metrics ?? []).map((metric) => (
                <MetricCard key={metric.key} metric={metric} />
              ))}
            </div>
            {!data && !error ? <p className="liq-note">Cargando indicadores…</p> : null}
          </section>

          <section className="liq-agenda">
            <h2>Agenda</h2>
            <p className="liq-note">
              {FED_RELEASE_NOTE} · próximo {formatShortDate(nextThursdayIso())}
            </p>
            {alert.permission === "default" ? (
              <button className="liq-notify" type="button" onClick={alert.requestPermission}>
                Avisarme cuando cambie
              </button>
            ) : null}
            {alert.permission === "granted" ? (
              <p className="liq-note liq-notify-on">
                Avisos activados. Te salta una notificación cuando cambia el régimen,
                se enciende el estrés o llega un reporte con un salto grande.
              </p>
            ) : null}
            {alert.permission === "denied" ? (
              <p className="liq-note">
                Notificaciones bloqueadas en este navegador. El aviso igual te aparece
                como barra arriba de todo al abrir la app.
              </p>
            ) : null}
            {upcoming.length ? null : (
              <p className="liq-note liq-fomc-empty">
                Se acabó el calendario cargado. La Fed publica el del año siguiente en
                federalreserve.gov; se actualiza en lib/liquidity-config.ts.
              </p>
            )}
            <ul className="liq-fomc">
              {upcoming.map((meeting) => (
                <li key={meeting.start}>
                  <b>{formatShortDate(meeting.end)}</b>
                  {meeting.projections ? <em>con proyecciones</em> : null}
                  <span>Reunión {meetingRange(meeting.start, meeting.end)}</span>
                </li>
              ))}
            </ul>
          </section>

          <p className="liq-disclaimer">{LIQUIDITY_DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}
