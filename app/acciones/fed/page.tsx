import type { Metadata } from "next";
import { FedView } from "@/components/FedView";

export const metadata: Metadata = { title: "Fed y acciones" };

export default function StocksFedPage() {
  return <FedView />;
}
