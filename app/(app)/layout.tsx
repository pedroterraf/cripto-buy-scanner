import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

/** Todas las pestañas comparten el escaneo y los datos: el shell vive acá. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
