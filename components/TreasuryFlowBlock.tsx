"use client";

import { useEffect, useRef } from "react";
import { drawTreasuryChart, type TreasuryChartHandle } from "@/lib/draw-treasury-chart";
import { formatDeltaUsdB } from "@/lib/format";
import type { TreasuryDay, TreasuryFlow } from "@/lib/types";

/** Menos de esto en un día o semana es ruido: lo mostramos como neutro. */
const FLAT_B = 1;

function toneOf(value: number | null): "up" | "down" | "flat" {
  if (value == null || Math.abs(value) < FLAT_B) return "flat";
  return value > 0 ? "up" : "down";
}

function verbOf(value: number | null): string {
  const tone = toneOf(value);
  if (tone === "up") return "Devuelve dólares";
  if (tone === "down") return "Saca dólares";
  return "Neutro";
}

/** "lun 15 dic" */
function dayLabel(iso: string): string {
  const date = new Date(iso + "T00:00:00Z");
  const weekday = date.toLocaleDateString("es-AR", { weekday: "short", timeZone: "UTC" });
  const rest = date.toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return weekday.replace(".", "") + " " + rest.replace(".", "");
}

/** Qué se mueve ese día: letras, bonos o los dos. */
function whatOf(day: TreasuryDay): string {
  const parts: string[] = [];
  if (Math.abs(day.bills) >= FLAT_B) parts.push("Letras " + formatDeltaUsdB(day.bills));
  if (Math.abs(day.coupons) >= FLAT_B) parts.push("Bonos " + formatDeltaUsdB(day.coupons));
  return parts.length ? parts.join(" · ") : "Rollover parejo";
}

function Stat({ label, value }: { label: string; value: number | null }) {
  const tone = toneOf(value);
  return (
    <div className={`tsy-stat tsy-stat-${tone}`}>
      <span className="liq-kicker">{label}</span>
      <strong className={`tone-${tone}`}>
        {value == null ? "—" : formatDeltaUsdB(value)}
      </strong>
      <span className={`tsy-verb tone-${tone}`}>{value == null ? "Sin datos" : verbOf(value)}</span>
    </div>
  );
}

interface TreasuryFlowBlockProps {
  flow: TreasuryFlow | null;
  compact: boolean;
}

export function TreasuryFlowBlock({ flow, compact }: TreasuryFlowBlockProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<TreasuryChartHandle | null>(null);
  const weeks = flow?.weeks ?? null;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !weeks?.length) return;
    handleRef.current = drawTreasuryChart(host, weeks, compact);
    return () => {
      handleRef.current?.chart.remove();
      handleRef.current = null;
      host.replaceChildren();
    };
  }, [weeks, compact]);

  const today = new Date().toISOString().slice(0, 10);
  const until = flow?.forecastUntil ? dayLabel(flow.forecastUntil) : null;

  return (
    <section className="liq-tsy">
      <h2>Tesoro: ¿saca o pone dólares?</h2>
      <p className="liq-note">
        Si el Tesoro vende más deuda de la que le vence, saca dólares del mercado
        (rojo). Si le vence más de lo que vende, los devuelve (verde). Los montos ya
        están anunciados, así que los próximos días se saben de antemano.
      </p>

      {flow?.error && !flow.weeks.length ? (
        <p className="liq-off-note">{flow.error}</p>
      ) : null}

      <div className="tsy-stats">
        <Stat
          label={until ? "Próximos días · hasta " + until : "Próximos días"}
          value={flow?.upcomingNet ?? null}
        />
        <Stat label="Últimas 4 semanas" value={flow?.last4wNet ?? null} />
      </div>

      {flow?.upcoming.length ? (
        <ul className="tsy-days">
          {flow.upcoming.map((day) => {
            const tone = toneOf(day.net);
            return (
              <li key={day.date} className={`tsy-day tsy-day-${tone}`}>
                <b>
                  {dayLabel(day.date)}
                  {day.date === today ? <em>hoy</em> : null}
                </b>
                <span className="tsy-what">{whatOf(day)}</span>
                <strong className={`tone-${tone}`}>{formatDeltaUsdB(day.net)}</strong>
              </li>
            );
          })}
        </ul>
      ) : flow ? (
        <p className="liq-note">Todavía no hay subastas anunciadas para los próximos días.</p>
      ) : (
        <p className="liq-note">Cargando subastas…</p>
      )}

      <h3 className="liq-subhead">Semana a semana, último año</h3>
      <div className="liq-legend tsy-legend">
        <span className="legend-up">Devuelve</span>
        <span className="legend-down">Saca</span>
        <span className="legend-forecast">Previsto</span>
      </div>
      <div className="tsy-chart-stage">
        {!weeks?.length && flow ? <p className="chart-error">Sin datos de subastas</p> : null}
        <div className="chart-host" ref={hostRef} data-testid="tsy-chart-host" />
      </div>
      <p className="liq-source">
        Monto subastado al público menos lo que vence en manos privadas, por día de
        liquidación. No incluye intereses ni lo que rueda la Fed. Fuente: TreasuryDirect
        y Fiscal Data (Tesoro de EE.UU.).
      </p>
    </section>
  );
}
