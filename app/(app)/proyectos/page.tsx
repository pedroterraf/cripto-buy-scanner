import type { Metadata } from "next";
import { ProjectScreen } from "@/components/RouteScreens";

export const metadata: Metadata = { title: "Proyectos" };

export default function ProyectosPage() {
  return <ProjectScreen ticker={null} />;
}
