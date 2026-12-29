import type { Metadata } from "next";
import { StockCrashScreen } from "@/components/StockMacroScreens";

export const metadata: Metadata = { title: "Crash y acciones" };

export default function StocksCrashPage() {
  return <StockCrashScreen />;
}
