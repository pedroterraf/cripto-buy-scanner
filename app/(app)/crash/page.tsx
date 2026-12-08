import type { Metadata } from "next";
import { CrashScreen } from "@/components/RouteScreens";

export const metadata: Metadata = { title: "Crash" };

export default function CrashPage() {
  return <CrashScreen />;
}
