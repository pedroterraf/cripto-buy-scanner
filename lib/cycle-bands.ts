// Franjas de fondo con las fases del ciclo de halving y líneas en cada halving,
// para cualquier gráfico de lightweight-charts. Las proyectadas van más tenues
// y con borde punteado.

import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import { CYCLE_PHASES } from "@/lib/cycle-config";
import type { CycleBand } from "@/lib/cycle";

type DrawTarget = Parameters<IPrimitivePaneRenderer["draw"]>[0];

export interface CycleOverlay {
  bands: CycleBand[];
  halvings: { date: string; projected: boolean }[];
}

const DAY_MS = 86_400_000;

/**
 * Índice lógico (fraccionario) de una fecha según las velas. Antes de la
 * primera o después de la última se extrapola a una barra cada `stepDays`: así
 * las fases futuras caen donde caerían las velas que todavía no existen.
 */
function logicalOf(times: string[], date: string, stepDays: number): number {
  if (!times.length) return 0;
  const lastIndex = times.length - 1;
  const t = Date.parse(date);
  if (date <= times[0]) return (t - Date.parse(times[0])) / (stepDays * DAY_MS);
  if (date >= times[lastIndex]) {
    return lastIndex + (t - Date.parse(times[lastIndex])) / (stepDays * DAY_MS);
  }
  let lo = 0;
  let hi = lastIndex;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= date) lo = mid;
    else hi = mid;
  }
  const a = Date.parse(times[lo]);
  const b = Date.parse(times[hi]);
  return lo + (b > a ? (t - a) / (b - a) : 0);
}

class BandsRenderer implements IPrimitivePaneRenderer {
  constructor(
    private readonly chart: IChartApi,
    private readonly times: string[],
    private readonly overlay: CycleOverlay,
    private readonly compact: boolean,
    private readonly stepDays: number,
  ) {}

  draw(): void {
    return;
  }

  drawBackground(target: DrawTarget): void {
    const scale = this.chart.timeScale();
    // logicalToCoordinate devuelve 0 con un índice fraccionario fuera de los
    // datos: se interpola entre los dos enteros vecinos.
    const xOf = (date: string): number | null => {
      const logical = logicalOf(this.times, date, this.stepDays);
      const base = Math.floor(logical);
      const a = scale.logicalToCoordinate(base as Logical);
      const b = scale.logicalToCoordinate((base + 1) as Logical);
      if (a == null || b == null) return null;
      return a + (b - a) * (logical - base);
    };

    target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio, verticalPixelRatio, bitmapSize }) => {
      const height = bitmapSize.height;
      const fontPx = Math.round((this.compact ? 9 : 10) * verticalPixelRatio);
      context.font = `${fontPx}px "IBM Plex Mono", ui-monospace, monospace`;
      context.textBaseline = "top";

      for (const band of this.overlay.bands) {
        const x1 = xOf(band.start);
        const x2 = xOf(band.end);
        if (x1 == null || x2 == null) continue;
        const left = Math.round(Math.min(x1, x2) * horizontalPixelRatio);
        const right = Math.round(Math.max(x1, x2) * horizontalPixelRatio);
        if (right <= 0 || left >= bitmapSize.width || right - left < 1) continue;
        const color = CYCLE_PHASES[band.key].color;
        context.globalAlpha = band.projected ? 0.1 : 0.11;
        context.fillStyle = color;
        context.fillRect(left, 0, right - left, height);

        if (band.projected) {
          context.globalAlpha = 0.6;
          context.strokeStyle = color;
          context.lineWidth = Math.max(1, horizontalPixelRatio);
          context.setLineDash([4 * horizontalPixelRatio, 4 * horizontalPixelRatio]);
          context.strokeRect(left + 0.5, 0.5, right - left - 1, height - 1);
          context.setLineDash([]);
        }

        const label = CYCLE_PHASES[band.key].short;
        const width = context.measureText(label).width;
        if (right - left > width + 8 * horizontalPixelRatio) {
          context.globalAlpha = band.projected ? 0.6 : 0.8;
          context.fillStyle = color;
          context.fillText(label, left + 4 * horizontalPixelRatio, 4 * verticalPixelRatio);
        }
      }

      const first = this.times[0];
      for (const halving of this.overlay.halvings) {
        // Antes de la primera vela no hay nada que marcar.
        if (!first || halving.date < first) continue;
        const x = xOf(halving.date);
        if (x == null) continue;
        const px = Math.round(x * horizontalPixelRatio);
        if (px < 0 || px > bitmapSize.width) continue;
        context.globalAlpha = 0.85;
        context.strokeStyle = "#c45c4a";
        context.lineWidth = Math.max(1, horizontalPixelRatio);
        context.setLineDash(halving.projected ? [5 * horizontalPixelRatio, 4 * horizontalPixelRatio] : []);
        context.beginPath();
        context.moveTo(px + 0.5, 0);
        context.lineTo(px + 0.5, height);
        context.stroke();
        context.setLineDash([]);
        const label = "Halving " + halving.date.slice(0, 4);
        context.fillStyle = "#c45c4a";
        context.fillText(label, px + 4 * horizontalPixelRatio, height - (fontPx + 6 * verticalPixelRatio));
      }
      context.globalAlpha = 1;
    });
  }
}

class BandsView implements IPrimitivePaneView {
  constructor(private readonly bands: BandsRenderer) {}

  zOrder() {
    return "bottom" as const;
  }

  renderer() {
    return this.bands;
  }
}

/**
 * `times` son los tiempos de las velas en orden (YYYY-MM-DD); el array puede
 * crecer con la vela en vivo. `stepDays`: 7 en semanal, 1 en diario.
 */
export class CycleBandsPrimitive implements ISeriesPrimitive<Time> {
  private view: BandsView | null = null;

  constructor(
    private readonly times: string[],
    private readonly overlay: CycleOverlay,
    private readonly compact: boolean,
    private readonly stepDays: number,
  ) {}

  attached({ chart }: SeriesAttachedParameter<Time>): void {
    this.view = new BandsView(
      new BandsRenderer(chart as IChartApi, this.times, this.overlay, this.compact, this.stepDays),
    );
  }

  detached(): void {
    this.view = null;
  }

  paneViews() {
    return this.view ? [this.view] : [];
  }
}

/** Barras (de `stepDays`) entre la última vela y `until`. */
export function barsUntil(lastTime: string, stepDays: number, until: string): number {
  const span = Date.parse(until) - Date.parse(lastTime);
  return span > 0 ? Math.ceil(span / (stepDays * DAY_MS)) : 0;
}
