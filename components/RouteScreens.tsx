"use client";

// Cada pestaña es una ruta: estas pantallas leen los datos compartidos del
// layout (AppShell) y resuelven la navegación con la URL.

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApp, useEscape } from "@/components/AppShell";
import { CrashView } from "@/components/CrashView";
import { CycleView } from "@/components/CycleView";
import { LiquidityView } from "@/components/LiquidityView";
import { ProjectView } from "@/components/ProjectView";

/** Escape vuelve a Zonas desde las pestañas de macro. */
function useEscapeTo(href: string): void {
  const router = useRouter();
  useEscape(() => router.push(href));
}

export function LiquidezScreen() {
  const { liquidity, liquidityAlert } = useApp();
  const { dismiss } = liquidityAlert;
  useEscapeTo("/");
  // Entrar a Liquidez cuenta como haber visto todos los avisos.
  useEffect(() => {
    dismiss(true);
  }, [dismiss, liquidity.data]);
  return <LiquidityView liquidity={liquidity} alert={liquidityAlert} />;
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
