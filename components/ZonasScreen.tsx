"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useApp, useEscape } from "@/components/AppShell";
import { ChartPanel } from "@/components/ChartPanel";
import { MobileSheet } from "@/components/MobileSheet";
import { TokenCard } from "@/components/TokenCard";
import { WAIT_SORT_KEY } from "@/lib/constants";
import { compareScanRows } from "@/lib/evaluate";
import type { ScanRow, WaitSort } from "@/lib/types";

/** Ruta /: el escáner de zonas con la lista y el gráfico del token elegido. */
export function ZonasScreen() {
  const router = useRouter();
  const { desktop, rows, stamp, scanning, error, scan, valuation, cycle } = useApp();
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [sheetRow, setSheetRow] = useState<ScanRow | null>(null);
  const [waitSort, setWaitSort] = useState<WaitSort>("buy");

  // El elegido sigue al último escaneo.
  const selected = useMemo(
    () => (selectedTicker ? rows.find((row) => row.ticker === selectedTicker) ?? null : null),
    [rows, selectedTicker],
  );

  useEffect(() => {
    const saved = window.localStorage.getItem(WAIT_SORT_KEY);
    if (saved === "buy" || saved === "sell") setWaitSort(saved);
  }, []);

  // La hoja móvil conserva el último token mientras se cierra.
  useEffect(() => {
    if (selected) setSheetRow(selected);
  }, [selected]);

  useEscape(() => setSelectedTicker(null));

  const listed = useMemo(
    () => [...rows].sort((a, b) => compareScanRows(a, b, waitSort)),
    [rows, waitSort],
  );

  const nSell = listed.filter((row) => row.status === "sell").length;
  const nBuy = listed.filter((row) => row.status === "buy").length;
  const nBelow = listed.filter((row) => row.status === "wait" && row.belowLadder).length;
  const nWait = listed.filter((row) => row.status === "wait" && !row.belowLadder).length;
  const nDead = listed.filter((row) => row.status === "dead").length;

  function chooseWaitSort(next: WaitSort): void {
    setWaitSort(next);
    window.localStorage.setItem(WAIT_SORT_KEY, next);
  }

  const select = (row: ScanRow | null) => setSelectedTicker(row?.ticker ?? null);
  const close = () => setSelectedTicker(null);

  return (
    <>
      <header className="topbar">
        <div>
          <h1>Zonas de compra</h1>
          <div className="stamp">{stamp}</div>
        </div>
        <button
          className={`scan${scanning ? " scanning" : ""}`}
          type="button"
          disabled={scanning}
          aria-busy={scanning}
          onClick={() => void scan()}
        >
          <span className="scan-label">Escanear</span>
          <span className="scan-loader" aria-hidden="true" />
        </button>
      </header>

      <div className="workspace">
        <div className="sidebar">
          <section className={`tally${nBelow ? " wide" : ""}`} aria-live="polite">
            <div>
              <span>En venta</span>
              <strong className="sell-count">{rows.length ? nSell : "—"}</strong>
            </div>
            <div>
              <span>En compra</span>
              <strong className="buy-count">{rows.length ? nBuy : "—"}</strong>
            </div>
            {nBelow ? (
              <div>
                <span>Bajo plan</span>
                <strong className="below-count">{nBelow}</strong>
              </div>
            ) : null}
            <div>
              <span>Esperar</span>
              <strong>{rows.length ? nWait : "—"}</strong>
            </div>
            <div>
              <span>Inv.</span>
              <strong>{rows.length ? nDead : "—"}</strong>
            </div>
          </section>
          <div className="wait-sort" role="group" aria-label="Ordenar espera">
            <span>Cerca de</span>
            <button
              type="button"
              aria-pressed={waitSort === "buy"}
              aria-label="Ordenar espera cerca de compra"
              onClick={() => chooseWaitSort("buy")}
            >
              Compra
            </button>
            <button
              type="button"
              aria-pressed={waitSort === "sell"}
              aria-label="Ordenar espera cerca de venta"
              onClick={() => chooseWaitSort("sell")}
            >
              Venta
            </button>
          </div>
          <div className="list">
            {listed.map((row) => (
              <TokenCard
                key={row.ticker}
                row={row}
                selected={selected?.ticker === row.ticker}
                onSelect={select}
                onOpenDossier={(ticker) => router.push("/proyectos/" + ticker + "?desde=zonas")}
                valuation={valuation.data?.rows.find((item) => item.ticker === row.ticker) ?? null}
              />
            ))}
          </div>
          {error ? <p className="err">{error}</p> : null}
        </div>

        {desktop ? (
          <ChartPanel row={selected} desktop onClose={close} cycle={cycle.overlay} />
        ) : null}
      </div>

      {desktop ? null : (
        <MobileSheet open={Boolean(selected)} onClose={close}>
          <ChartPanel
            row={selected ?? sheetRow}
            desktop={false}
            onClose={close}
            cycle={cycle.overlay}
          />
        </MobileSheet>
      )}
    </>
  );
}
