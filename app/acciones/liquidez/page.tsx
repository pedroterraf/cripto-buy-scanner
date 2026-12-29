import type { Metadata } from "next";
import { StockLiquidityScreen } from "@/components/StockMacroScreens";

export const metadata: Metadata = { title: "Liquidez y acciones" };

export default function StocksLiquidityPage() {
  return <StockLiquidityScreen />;
}
