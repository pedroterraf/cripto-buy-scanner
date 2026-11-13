import type { SeriesPoint } from "@/lib/types";

/** Dirección visible, ya corregida para los indicadores donde subir es malo. */
function toneOf(value: number, inverted: boolean): "up" | "down" | "flat" {
  if (value === 0) return "flat";
  const good = inverted ? value < 0 : value > 0;
  return good ? "up" : "down";
}

export function Sparkline({ points, inverted }: { points: SeriesPoint[]; inverted: boolean }) {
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
