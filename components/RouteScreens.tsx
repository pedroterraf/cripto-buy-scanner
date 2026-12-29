"use client";

// Cada pestaña es una ruta: estas pantallas leen los datos compartidos del
// layout (AppShell) y resuelven la navegación con la URL.

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useApp, useEscape } from "@/components/AppShell";
import { CrashView } from "@/components/CrashView";
import { CycleView } from "@/components/CycleView";
import { LiquidityView, type LiquidityAsset } from "@/components/LiquidityView";
import { ProjectView } from "@/components/ProjectView";
import { fetchKlines } from "@/lib/binance";
import { WEEKLY_KLINE_LIMIT } from "@/lib/constants";
import type { SeriesPoint } from "@/lib/types";

/** Escape vuelve a Zonas desde las pestañas de macro. */
function useEscapeTo(href: string): void {
  const router = useRouter();
  useEscape(() => router.push(href));
}

/** BTC semanal, para compararlo con la liquidez. */
function useBtc(): LiquidityAsset {
  const [points, setPoints] = useState<SeriesPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchKlines("BTCUSDT", "1w", WEEKLY_KLINE_LIMIT).then(
      (candles) => {
        if (!cancelled) setPoints(candles.map((candle) => ({ date: candle.time, value: candle.close })));
      },
      (caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "red");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return useMemo(() => ({ label: "BTC", points, error }), [points, error]);
}

export function LiquidezScreen() {
  const btc = useBtc();
  const { liquidity, liquidityAlert } = useApp();
  const { dismiss } = liquidityAlert;
  useEscapeTo("/");
  // Entrar a Liquidez cuenta como haber visto todos los avisos.
  useEffect(() => {
    dismiss(true);
  }, [dismiss, liquidity.data]);
  return <LiquidityView liquidity={liquidity} alert={liquidityAlert} asset={btc} />;
}

export function CrashScreen() {
  const { crash } = useApp();
  useEscapeTo("/");
  return <CrashView crash={crash} />;
}

export function CicloScreen() {
  const { cycle, liquidity, crash } = useApp();
  useEscapeTo("/");
  return <CycleView cycle={cycle} liquidity={liquidity} crash={crash} />;
}

interface ProjectScreenProps {
  /** Ficha abierta; null en el catálogo. */
  ticker: string | null;
  guide?: boolean;
  /** Se abrió desde una tarjeta de Zonas: volver lleva ahí. */
  fromZonas?: boolean;
}

/** /proyectos, /proyectos/guia y /proyectos/[ticker]. */
export function ProjectScreen({ ticker, guide = false, fromZonas = false }: ProjectScreenProps) {
  const router = useRouter();
  const { valuation } = useApp();
  const back = () => {
    if (guide) router.push("/proyectos");
    else if (ticker) router.push(fromZonas ? "/" : "/proyectos");
    else router.push("/");
  };
  useEscape(back);
  return (
    <ProjectView
      ticker={ticker}
      showGuide={guide}
      fromZonas={fromZonas}
      onBack={back}
      onOpenToken={(next) => router.push("/proyectos/" + next)}
      onOpenGuide={() => router.push("/proyectos/guia")}
      valuation={valuation}
    />
  );
}
