import type { Metadata } from "next";
import { MacroView } from "@/components/MacroView";

export const metadata: Metadata = { title: "Macro" };

export default function MacroPage() {
  return <MacroView />;
}
