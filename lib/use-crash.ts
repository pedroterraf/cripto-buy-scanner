"use client";

import type { CrashPayload } from "@/lib/types";
import { useServerData, type ServerDataState } from "@/lib/use-server-data";

export type CrashState = ServerDataState<CrashPayload>;

/**
 * Estado de la pestaña Crash. Vive en el shell de la app: cada escaneo de
 * precios refresca también la tasa AAA, los beneficios y la ventana estimada.
 */
export function useCrash(): CrashState {
  return useServerData<CrashPayload>("/api/crash", "crash");
}
