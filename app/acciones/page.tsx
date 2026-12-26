import type { Metadata } from "next";
import { StocksScanner } from "@/components/StocksScanner";

export const metadata: Metadata = { title: "Acciones" };

export default function StocksPage() {
  return <StocksScanner />;
}
