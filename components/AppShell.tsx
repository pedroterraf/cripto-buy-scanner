"use client";

// Lo que comparten todas las rutas: precios escaneados, liquidez, crash,
// valuación y ciclo. Vive en el layout, así cambiar de ruta no vuelve a pedir
// nada y cada escaneo refresca todas las pestañas.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LiquidityAlertBar } from "@/components/LiquidityAlertBar";
import { SectionSwitch } from "@/components/SectionSwitch";
import { fetchSpotPrices } from "@/lib/binance";
import { DESKTOP_MIN_PX, SCAN_INTERVAL_MS } from "@/lib/constants";
import { assignRelativeStars, evaluateToken } from "@/lib/evaluate";
import { TOKENS } from "@/lib/tokens";
import { useCrash, type CrashState } from "@/lib/use-crash";
import { useCycle, type CycleState } from "@/lib/use-cycle";
import { useLiquidity, type LiquidityState } from "@/lib/use-liquidity";
import { useLiquidityAlert, type LiquidityAlertState } from "@/lib/use-liquidity-alert";
import { useValuation, type ValuationState } from "@/lib/use-valuation";
import type { ScanRow } from "@/lib/types";

export interface AppState {
  desktop: boolean;
  rows: ScanRow[];
  stamp: string;
  scanning: boolean;
  error: string | null;
  scan: () => Promise<void>;
  liquidity: LiquidityState;
  liquidityAlert: LiquidityAlertState;
  crash: CrashState;
  valuation: ValuationState;
  cycle: CycleState;
}

const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp fuera de AppShell");
  return value;
}

export function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(`(min-width: ${DESKTOP_MIN_PX}px)`);
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return desktop;
}

/** Corre `onEscape` con la tecla Escape mientras el componente está montado. */
export function useEscape(onEscape: () => void): void {
  const ref = useRef(onEscape);
  useEffect(() => {
    ref.current = onEscape;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") ref.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

const TABS = [
  { href: "/", label: "Zonas", match: (path: string) => path === "/" },
  { href: "/proyectos", label: "Proyectos", match: (path: string) => path.startsWith("/proyectos") },
  { href: "/liquidez", label: "Liquidez", match: (path: string) => path === "/liquidez" },
  { href: "/crash", label: "Crash", match: (path: string) => path === "/crash" },
  { href: "/ciclo", label: "Ciclo", match: (path: string) => path === "/ciclo" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const desktop = useDesktop();
  const liquidity = useLiquidity();
  const liquidityAlert = useLiquidityAlert(liquidity.data);
  const crash = useCrash();
  const valuation = useValuation();
  const cycle = useCycle();
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stamp, setStamp] = useState("Sin datos");
  const scanningRef = useRef(false);

  const reloadLiquidity = liquidity.reload;
  const reloadCrash = crash.reload;
  const reloadValuation = valuation.reload;
  const reloadCycle = cycle.reload;

  const scan = useCallback(async () => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    setError(null);
    void reloadLiquidity();
    void reloadCrash();
    void reloadValuation();
    void reloadCycle();
    try {
      const prices = await fetchSpotPrices();
      const next: ScanRow[] = TOKENS.map((token) => {
        const spot = prices[token.symbol];
        if (!Number.isFinite(spot)) {
          return {
            ticker: token.ticker,
            spot: 0,
            digits: token.digits,
            token,
            status: "wait" as const,
            badge: "Sin precio",
            fill: "—",
            detail: "Binance no devolvió " + token.symbol,
            stars: 1,
          };
        }
        return evaluateToken(token, spot);
      });
      setRows(assignRelativeStars(next));
      setStamp(
        "Binance " +
          new Date().toLocaleString("es-AR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
      );
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "red";
      setError("No pude leer Binance (" + message + ").");
    } finally {
      scanningRef.current = false;
      setScanning(false);
    }
  }, [reloadLiquidity, reloadCrash, reloadValuation, reloadCycle]);

  useEffect(() => {
    void scan();
    const timer = window.setInterval(() => {
      void scan();
    }, SCAN_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [scan]);

  const state: AppState = {
    desktop,
    rows,
    stamp,
    scanning,
    error,
    scan,
    liquidity,
    liquidityAlert,
    crash,
    valuation,
    cycle,
  };

  return (
    <AppContext.Provider value={state}>
      <div className="app">
        <SectionSwitch current="cripto" />
        {liquidityAlert.alert && pathname !== "/liquidez" ? (
          <LiquidityAlertBar
            alert={liquidityAlert.alert}
            onOpen={() => router.push("/liquidez")}
            onDismiss={() => liquidityAlert.dismiss()}
          />
        ) : null}

        {children}

        <nav className="tabbar">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.match(pathname) ? "page" : undefined}
            >
              {tab.label}
              {tab.href === "/liquidez" && liquidityAlert.alert ? (
                <span className="tab-dot" aria-label="hay un aviso" />
              ) : null}
            </Link>
          ))}
        </nav>
      </div>
    </AppContext.Provider>
  );
}
