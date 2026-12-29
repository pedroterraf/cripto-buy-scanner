"use client";

import { useEffect, useRef } from "react";
import {
  drawDualChart,
  type ChartBand,
  type DualChartHandle,
  type DualLine,
} from "@/lib/draw-dual-chart";

interface DualChartProps {
  left: DualLine | null;
  right: DualLine | null;
  bands: ChartBand[];
  desktop: boolean;
  testId: string;
}

/** Dos series con doble eje. Las líneas tienen que venir memorizadas. */
export function DualChart({ left, right, bands, desktop, testId }: DualChartProps) {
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
