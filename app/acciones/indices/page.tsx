import type { Metadata } from "next";
import { IndicesView } from "@/components/IndicesView";

export const metadata: Metadata = { title: "Índices" };

export default function IndicesPage() {
  return <IndicesView />;
}
