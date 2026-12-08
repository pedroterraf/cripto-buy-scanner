import type { Metadata } from "next";
import { ProjectScreen } from "@/components/RouteScreens";

export const metadata: Metadata = { title: "Guía de proyectos" };

export default function GuiaPage() {
  return <ProjectScreen ticker={null} guide />;
}
