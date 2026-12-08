"use client";

import {
  FEAR_GREED_BUY_AT,
  FEAR_GREED_SELL_AT,
  MVRV_BUY_BELOW,
  MVRV_SELL_SHARE,
} from "@/lib/cycle-config";
import type { CycleModel } from "@/lib/cycle";
import { liveMvrv } from "@/lib/cycle-signals";
import { formatPrice } from "@/lib/format";
import type { CycleHistoryPayload, SparkPoint } from "@/lib/types";

const WIDTH = 300;
const HEIGHT = 72;

interface Mark {
  date: string;
  kind: "top" | "bottom";
}

interface SparkProps {
  points: SparkPoint[];
  min: number;
  max: number;
  buyAt: number;
  sellAt: number | null;
  marks: Mark[];
  label: string;
}

/** Curva semanal con las líneas de compra y venta y los techos y pisos marcados. */
function Spark({ points, min, max, buyAt, sellAt, marks, label }: SparkProps) {
  if (points.length < 2) return null;
  const t0 = Date.parse(points[0].time);
  const t1 = Date.parse(points[points.length - 1].time);
  const x = (time: string) => ((Date.parse(time) - t0) / (t1 - t0)) * WIDTH;
  const y = (value: number) =>
    HEIGHT - ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * HEIGHT;
  const path = points
    .map((point, index) => (index ? "L" : "M") + x(point.time).toFixed(1) + " " + y(point.value).toFixed(1))
    .join(" ");
  const last = points[points.length - 1];
  return (
    <svg
      className="cyc-spark"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {marks
        .filter((mark) => mark.date >= points[0].time && mark.date <= last.time)
        .map((mark) => (
          <line
            key={mark.kind + mark.date}
            x1={x(mark.date)}
            x2={x(mark.date)}
            y1={0}
            y2={HEIGHT}
            className={mark.kind === "top" ? "cyc-spark-top" : "cyc-spark-bottom"}
          />
        ))}
      <line x1={0} x2={WIDTH} y1={y(buyAt)} y2={y(buyAt)} className="cyc-spark-buy" />
      {sellAt != null ? (
        <line x1={0} x2={WIDTH} y1={y(sellAt)} y2={y(sellAt)} className="cyc-spark-sell" />
      ) : null}
      <path d={path} className="cyc-spark-line" />
      <line
        x1={x(last.time)}
        x2={x(last.time)}
        y1={y(last.value) - 5}
        y2={y(last.value) + 5}
        className="cyc-spark-now"
      />
    </svg>
  );
}

function toneOf(value: number, buyAt: number, sellAt: number | null, buyBelow: boolean): string {
  if (buyBelow ? value < buyAt : value <= buyAt) return "tsy-stat-up";
  if (sellAt != null && value >= sellAt) return "tsy-stat-down";
  return "tsy-stat-flat";
}

interface CycleGaugesProps {
  model: CycleModel;
  history: CycleHistoryPayload;
}

/** MVRV y miedo y codicia contra lo que marcaron en techos y pisos anteriores. */
export function CycleGauges({ model, history }: CycleGaugesProps) {
  const marks: Mark[] = history.cycles.flatMap((cycle) => [
    { date: cycle.top.date, kind: "top" as const },
    ...(cycle.bottom ? [{ date: cycle.bottom.date, kind: "bottom" as const }] : []),
  ]);
  const mvrv = liveMvrv(model, history);
  const lastTop = [...history.cycles].reverse().find((cycle) => cycle.top.mvrv != null);
  const mvrvSell = lastTop?.top.mvrv ? lastTop.top.mvrv * MVRV_SELL_SHARE : null;
  const mvrvMax = Math.max(3.5, ...(history.mvrv?.spark ?? []).map((point) => point.value));
  const fng = history.fearGreed;

  if (!mvrv && !fng) return null;

  return (
    <div className="tsy-stats cyc-gauges">
      {mvrv && history.mvrv ? (
        <div className={`tsy-stat ${toneOf(mvrv.value, MVRV_BUY_BELOW, mvrvSell, true)}`}>
          <span className="liq-kicker">MVRV · precio realizado</span>
          <strong>
            {formatPrice(mvrv.value, 2)}
            <small> · {formatPrice(mvrv.realizedPrice, 0)} US$</small>
          </strong>
          <Spark
            points={history.mvrv.spark}
            min={0.4}
            max={mvrvMax}
            buyAt={MVRV_BUY_BELOW}
            sellAt={mvrvSell}
            marks={marks}
            label="MVRV semanal desde 2018"
          />
          <span className="liq-note">
            Compra debajo de {formatPrice(MVRV_BUY_BELOW, 0)} (BTC bajo su precio realizado)
            {mvrvSell != null ? "; venta desde " + formatPrice(mvrvSell, 2) : ""}. Líneas: techos en
            rosa, pisos en verde.
          </span>
        </div>
      ) : null}
      {fng ? (
        <div className={`tsy-stat ${toneOf(fng.avg7, FEAR_GREED_BUY_AT, FEAR_GREED_SELL_AT, false)}`}>
          <span className="liq-kicker">Miedo y codicia · 7 días</span>
          <strong>
            {formatPrice(fng.avg7, 0)}
            <small> · hoy {fng.value}, {fng.label.toLowerCase()}</small>
          </strong>
          <Spark
            points={fng.spark}
            min={0}
            max={100}
            buyAt={FEAR_GREED_BUY_AT}
            sellAt={FEAR_GREED_SELL_AT}
            marks={marks}
            label="Miedo y codicia semanal desde 2018"
          />
          <span className="liq-note">
            Compra con {FEAR_GREED_BUY_AT} o menos, venta con {FEAR_GREED_SELL_AT} o más (alternative.me).
          </span>
        </div>
      ) : null}
    </div>
  );
}
