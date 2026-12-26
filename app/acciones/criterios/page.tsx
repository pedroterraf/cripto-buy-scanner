import type { Metadata } from "next";
import { StocksGuide } from "@/components/StocksGuide";

export const metadata: Metadata = { title: "Criterios para acciones" };

export default function StocksGuidePage() {
  return <StocksGuide />;
}
