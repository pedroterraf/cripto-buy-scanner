import type { CrashIndicator, RegimeRule } from "@/lib/types";

export type StageKey = "recuperacion" | "expansion" | "enfriamiento" | "recesion";
/** Lo que se muestra: la expansión se divide según la Fed y la inflación. */
export type StageView = StageKey | "expansion-madura";
export type ValuationKey = "barato" | "normal" | "caro" | "muy-caro";
export type ActionKey = "acumular" | "normal" | "de-a-poco" | "esperar";

export interface PriceLevel {
  label: string;
  price: number;
  /** Fracción contra el precio de hoy; negativa si tiene que bajar. */
  change: number;
}

export interface MacroPayload {
  generatedAt: string;
  /** null si falta el dato que la define. */
  stage: { key: StageKey; signals: RegimeRule[] } | null;
  valuation: {
    key: ValuationKey;
    /** 0 a 1: qué parte de su historia fue más barata que hoy. */
    percentile: number;
  } | null;
  indicators: CrashIndicator[];
  market: { price: number; drawdown: number; levels: PriceLevel[] };
  failed: string[];
}
