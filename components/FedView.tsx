"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useDesktop } from "@/components/AppShell";
import { DualChart } from "@/components/DualChart";
import { FomcList } from "@/components/FomcList";
import { IndicatorCard } from "@/components/MacroParts";
import { MacroHeader } from "@/components/MacroHeader";
import { useStocks } from "@/components/StocksShell";
import { CRASH_COLORS } from "@/lib/crash-config";
import type { ChartBand, DualLine } from "@/lib/draw-dual-chart";
import { FED_HISTORY_NOTE } from "@/lib/fed-config";
import { LIQUIDITY_DISCLAIMER } from "@/lib/liquidity-config";

const NO_BANDS: ChartBand[] = [];

/** Ruta /acciones/fed: qué está haciendo la Fed y cómo le pega a la bolsa. */
export function FedView() {
  const { fed, crash, liquidity } = useStocks();
  const { data, error } = fed;
  const desktop = useDesktop();
  const sp500 = crash.data?.charts.sp500;
  const regime = liquidity.data?.regime;

  const chart = useMemo<{ left: DualLine; right: DualLine } | null>(() => {
    if (!data?.rate.length || !sp500?.length) return null;
    const start = sp500[0].date;
    return {
      left: { points: sp500, color: CRASH_COLORS.sp500, title: "S&P 500", precision: 0, log: true },
      right: {
        points: data.rate.filter((point) => point.date >= start),
        color: CRASH_COLORS.aaa,
        title: "Tasa Fed",
        precision: 2,
      },
    };
  }, [data, sp500]);

  return (
    <div className="project-view">
      <MacroHeader title="Fed" state={fed} />
      <div className="liq-scroll">
        <div className="liq-body">
          {error ? <p className="err">{error}</p> : null}
          {data?.failed.length ? (
            <p className="liq-note liq-off-note">Sin datos de: {data.failed.join(", ")}</p>
          ) : null}

          {data ? (
            <section className="liq-regime" aria-live="polite">
              <div className="liq-regime-head">
                <div>
                  <span className="liq-kicker">Tasa de la Fed {data.range ? "· " + data.range : ""}</span>
                  <h2>{data.title}</h2>
                </div>
              </div>
              <p className="liq-blurb">{data.detail}</p>
              <p className="liq-note">{FED_HISTORY_NOTE}</p>
              {regime ? (
                <p className="idx-link">
                  Además de la tasa mueve la plata que hay en el sistema. Hoy la liquidez está:{" "}
                  <Link href="/acciones/liquidez">{regime.label}</Link>
                </p>
              ) : null}
            </section>
          ) : null}

          <section className="liq-cards-block">
            <h2>Lo que mira la Fed y lo que le pega a la bolsa</h2>
            <div className="liq-grid">
              {(data?.indicators ?? []).map((indicator) => (
                <IndicatorCard key={indicator.key} indicator={indicator} />
              ))}
            </div>
            {!data && !error ? <p className="liq-note">Cargando indicadores…</p> : null}
          </section>

          <section className="liq-chart-block">
            <div className="liq-chart-head">
              <div>
                <h2>S&amp;P 500 contra la tasa de la Fed</h2>
                <p className="liq-note">Últimos 10 años. La tasa es el techo del rango objetivo.</p>
              </div>
            </div>
            <div className="liq-legend">
              <span className="legend-sp">S&amp;P 500 (izq.)</span>
              <span className="legend-aaa">Tasa de la Fed, % (der.)</span>
            </div>
            <DualChart
              left={chart?.left ?? null}
              right={chart?.right ?? null}
              bands={NO_BANDS}
              desktop={desktop}
              testId="fed-chart"
            />
          </section>

          <section className="liq-agenda">
            <h2>Próximas decisiones de tasa</h2>
            <FomcList />
          </section>

          <p className="liq-disclaimer">{LIQUIDITY_DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}
