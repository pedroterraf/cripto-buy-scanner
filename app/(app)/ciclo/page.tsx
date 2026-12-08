import type { Metadata } from "next";
import { CicloScreen } from "@/components/RouteScreens";

export const metadata: Metadata = { title: "Ciclo" };

export default function CicloPage() {
  return <CicloScreen />;
}
