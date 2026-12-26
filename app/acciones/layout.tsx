import type { ReactNode } from "react";
import { StocksShell } from "@/components/StocksShell";

export default function StocksLayout({ children }: { children: ReactNode }) {
  return <StocksShell>{children}</StocksShell>;
}
