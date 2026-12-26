import type { Metadata } from "next";
import { StocksTable } from "@/components/StocksTable";

export const metadata: Metadata = { title: "Fundamentales de acciones" };

export default function StocksTablePage() {
  return <StocksTable />;
}
