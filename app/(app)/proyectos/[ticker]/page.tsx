import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectScreen } from "@/components/RouteScreens";
import { dossierByTicker } from "@/lib/dossier";

interface DossierPageProps {
  params: Promise<{ ticker: string }>;
  searchParams: Promise<{ desde?: string }>;
}

export async function generateMetadata({ params }: DossierPageProps): Promise<Metadata> {
  const { ticker } = await params;
  const item = dossierByTicker(ticker.toUpperCase());
  return { title: item ? item.ticker + " · " + item.name : "Proyecto" };
}

/** Ficha de un proyecto. `?desde=zonas` hace que volver lleve a Zonas. */
export default async function DossierPage({ params, searchParams }: DossierPageProps) {
  const { ticker } = await params;
  const { desde } = await searchParams;
  const item = dossierByTicker(ticker.toUpperCase());
  if (!item) notFound();
  return <ProjectScreen ticker={item.ticker} fromZonas={desde === "zonas"} />;
}
