"use client";

// Layout de la sección Acciones: escanea la lista y comparte los resultados
// entre sus pestañas. No carga nada de cripto.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LiquidityAlertBar } from "@/components/LiquidityAlertBar";
import { SectionSwitch } from "@/components/SectionSwitch";
import { LIST_REFRESH_MS, LOAD_CONCURRENCY, WATCHLIST } from "@/lib/stocks-config";
import type { FedPayload } from "@/lib/fed-types";
import type { IndicesPayload } from "@/lib/indices-types";
import type { MacroPayload } from "@/lib/macro-types";
import type { StockRow } from "@/lib/stocks-types";
import { useCrash, type CrashState } from "@/lib/use-crash";
import { useLiquidity, type LiquidityState } from "@/lib/use-liquidity";
import { useLiquidityAlert, type LiquidityAlertState } from "@/lib/use-liquidity-alert";
import { useServerData, type ServerDataState } from "@/lib/use-server-data";

export interface StockEntry {
  row: StockRow | null;
  error: string | null;
}

interface StocksState {
  entries: Record<string, StockEntry>;
  scanning: boolean;
  scan: () => Promise<void>;
  load: (ticker: string) => Promise<void>;
  /** Lo macro que mueve a toda la bolsa. */
  liquidity: LiquidityState;
  liquidityAlert: LiquidityAlertState;
  crash: CrashState;
  fed: ServerDataState<FedPayload>;
  indices: ServerDataState<IndicesPayload>;
  macro: ServerDataState<MacroPayload>;
}

const StocksContext = createContext<StocksState | null>(null);

export function useStocks(): StocksState {
  const value = useContext(StocksContext);
  if (!value) throw new Error("useStocks fuera de StocksShell");
  return value;
}

/** Lista, tabla y criterios son tres vistas de las mismas acciones. */
const LIST_VIEWS = [
  { href: "/acciones", label: "Lista" },
  { href: "/acciones/fundamentales", label: "Tabla" },
  { href: "/acciones/criterios", label: "Criterios" },
];

const TABS = [
  { href: "/acciones", label: "Acciones" },
  { href: "/acciones/macro", label: "Macro" },
  { href: "/acciones/indices", label: "Índices" },
  { href: "/acciones/fed", label: "Fed" },
  { href: "/acciones/liquidez", label: "Liquidez" },
  { href: "/acciones/crash", label: "Crash" },
];

const MACRO_WITH_ALERT = ["/acciones/macro", "/acciones/indices", "/acciones/fed", "/acciones/crash"];

export function StocksShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const liquidity = useLiquidity();
  const liquidityAlert = useLiquidityAlert(liquidity.data);
  const crash = useCrash();
  const fed = useServerData<FedPayload>("/api/fed", "la Fed");
  const indices = useServerData<IndicesPayload>("/api/indices", "índices");
  const macro = useServerData<MacroPayload>("/api/macro", "macro");
  const [entries, setEntries] = useState<Record<string, StockEntry>>({});
  const [scanning, setScanning] = useState(false);
  const scanningRef = useRef(false);

  const load = useCallback(async (ticker: string) => {
    try {
      const response = await fetch("/api/acciones/" + encodeURIComponent(ticker));
      const body = (await response.json()) as StockRow & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "API " + response.status);
      setEntries((prev) => ({ ...prev, [ticker]: { row: body, error: null } }));
    } catch (caught) {
      const error = caught instanceof Error ? caught.message : "red";
      // Si ya había datos se conservan, con el aviso de que no se refrescaron.
      setEntries((prev) => ({ ...prev, [ticker]: { row: prev[ticker]?.row ?? null, error } }));
    }
  }, []);

  const scan = useCallback(async () => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    const queue: string[] = [...WATCHLIST];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) await load(next);
    };
    await Promise.all(Array.from({ length: LOAD_CONCURRENCY }, worker));
    scanningRef.current = false;
    setScanning(false);
  }, [load]);

  const reloadLiquidity = liquidity.reload;
  const reloadCrash = crash.reload;
  const reloadFed = fed.reload;
  const reloadIndices = indices.reload;
  const reloadMacro = macro.reload;

  useEffect(() => {
    void scan();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void scan();
      void reloadLiquidity();
      void reloadCrash();
      void reloadFed();
      void reloadIndices();
      void reloadMacro();
    }, LIST_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [scan, reloadLiquidity, reloadCrash, reloadFed, reloadIndices, reloadMacro]);

  // Las fichas (/acciones/NVDA), la tabla y los criterios cuelgan de Acciones.
  const active = TABS.find((tab) => tab.href === pathname) ?? TABS[0];

  const state = useMemo(
    () => ({ entries, scanning, scan, load, liquidity, liquidityAlert, crash, fed, indices, macro }),
    [entries, scanning, scan, load, liquidity, liquidityAlert, crash, fed, indices, macro],
  );

  return (
    <StocksContext.Provider value={state}>
      <div className="app">
        <SectionSwitch current="acciones" />
        {/* En la lista y las fichas alcanza con el punto de la pestaña: la barra les saca lugar. */}
        {liquidityAlert.alert && MACRO_WITH_ALERT.includes(pathname) ? (
          <LiquidityAlertBar
            alert={liquidityAlert.alert}
            onOpen={() => router.push("/acciones/liquidez")}
            onDismiss={() => liquidityAlert.dismiss()}
          />
        ) : null}
        {LIST_VIEWS.some((view) => view.href === pathname) ? (
          <nav className="stk-views" aria-label="Vista de las acciones">
            {LIST_VIEWS.map((view) => (
              <Link
                key={view.href}
                href={view.href}
                aria-current={view.href === pathname ? "page" : undefined}
              >
                {view.label}
              </Link>
            ))}
          </nav>
        ) : null}
        {children}
        <nav className="tabbar" aria-label="Acciones">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab === active ? "page" : undefined}
            >
              {tab.label}
              {tab.href === "/acciones/liquidez" && liquidityAlert.alert ? (
                <span className="tab-dot" aria-label="hay un aviso" />
              ) : null}
            </Link>
          ))}
        </nav>
      </div>
    </StocksContext.Provider>
  );
}
