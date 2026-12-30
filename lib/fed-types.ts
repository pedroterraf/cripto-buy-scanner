import type { CrashIndicator, SeriesPoint } from "@/lib/types";

export type FedStance = "sube" | "baja" | "pausa" | "sin-datos";

export interface FedPayload {
  generatedAt: string;
  stance: FedStance;
  title: string;
  /** "4,00%–4,25%". */
  range: string | null;
  /** Último movimiento de la tasa y cambio en 6 meses. */
  detail: string;
  indicators: CrashIndicator[];
  /** Valor de la bolsa / PBI: va en Índices. */
  buffett: CrashIndicator;
  /** Techo del rango objetivo, semanal, para el gráfico. */
  rate: SeriesPoint[];
  /** Lecturas crudas para el contexto de Índices; null si faltan. */
  reads: { curve: number | null; sahm: number | null; nfci: number | null; rate6m: number | null; corePce: number | null };
  failed: string[];
}
