"use client";

// Liquidez y Crash dentro de Acciones: las mismas pantallas que en Cripto,
// comparadas contra el S&P 500 y sin lo que es solo de cripto.

import { useEffect, useMemo } from "react";
import { CrashView } from "@/components/CrashView";
import { LiquidityView } from "@/components/LiquidityView";
import { useStocks } from "@/components/StocksShell";

const CRYPTO_ONLY = ["stablecoins"];

export function StockLiquidityScreen() {
  const { liquidity, liquidityAlert, crash } = useStocks();
  const { dismiss } = liquidityAlert;
  // Entrar a Liquidez cuenta como haber visto todos los avisos.
  useEffect(() => {
    dismiss(true);
  }, [dismiss, liquidity.data]);
  const points = crash.data?.charts.sp500 ?? null;
  const error = crash.error ?? (points && !points.length ? "sin datos" : null);
  const asset = useMemo(() => ({ label: "S&P 500", points, error }), [points, error]);
  return <LiquidityView liquidity={liquidity} alert={liquidityAlert} asset={asset} hide={CRYPTO_ONLY} />;
}

export function StockCrashScreen() {
  return <CrashView crash={useStocks().crash} />;
}
