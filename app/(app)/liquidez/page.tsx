import type { Metadata } from "next";
import { LiquidezScreen } from "@/components/RouteScreens";

export const metadata: Metadata = { title: "Liquidez" };

export default function LiquidezPage() {
  return <LiquidezScreen />;
}
