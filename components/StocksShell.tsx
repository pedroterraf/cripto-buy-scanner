"use client";

// Layout de la sección Acciones: escanea la lista y comparte los resultados
// entre sus pestañas. No carga nada de cripto.

import Link from "next/link";
import { usePathname } from "next/navigation";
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
import { SectionSwitch } from "@/components/SectionSwitch";
import { LIST_REFRESH_MS, LOAD_CONCURRENCY, WATCHLIST } from "@/lib/stocks-config";
import type { StockRow } from "@/lib/stocks-types";

export interface StockEntry {
  row: StockRow | null;
  error: string | null;
}

interface StocksState {
  entries: Record<string, StockEntry>;
  scanning: boolean;
  scan: () => Promise<void>;
  load: (ticker: string) => Promise<void>;
}

const StocksContext = createContext<StocksState | null>(null);

export function useStocks(): StocksState {
  const value = useContext(StocksContext);
  if (!value) throw new Error("useStocks fuera de StocksShell");
  return value;
}

const TABS = [
  { href: "/acciones", label: "Escáner" },
  { href: "/acciones/fundamentales", label: "Fundamentales" },
  { href: "/acciones/criterios", label: "Criterios" },
];

export function StocksShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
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

  useEffect(() => {
    void scan();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void scan();
    }, LIST_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [scan]);

  // Las fichas (/acciones/NVDA) cuelgan del escáner.
  const active = TABS.find((tab) => tab.href === pathname) ?? TABS[0];

  const state = useMemo(
    () => ({ entries, scanning, scan, load }),
    [entries, scanning, scan, load],
  );

  return (
    <StocksContext.Provider value={state}>
      <div className="app">
        <SectionSwitch current="acciones" />
        {children}
        <nav className="tabbar" aria-label="Acciones">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab === active ? "page" : undefined}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
    </StocksContext.Provider>
  );
}
