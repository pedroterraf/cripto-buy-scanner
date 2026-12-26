import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StockDossier } from "@/components/StockDossier";
import { normalizeTicker } from "@/lib/stocks";

interface StockPageProps {
  params: Promise<{ ticker: string }>;
}

export async function generateMetadata({ params }: StockPageProps): Promise<Metadata> {
  return { title: normalizeTicker((await params).ticker) ?? "Acción" };
}

export default async function StockPage({ params }: StockPageProps) {
  const ticker = normalizeTicker((await params).ticker);
  if (!ticker) notFound();
  return <StockDossier key={ticker} ticker={ticker} />;
}
