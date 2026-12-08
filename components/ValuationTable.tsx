"use client";

import { formatMultiple, formatPct, formatUsdMillions } from "@/lib/format";
import { GROUP_LABEL } from "@/lib/valuation-config";
import type { ValuationPayload, ValuationRow } from "@/lib/types";

/** "−45 %" contra la mediana del grupo, o la razón por la que no hay número. */
export function valuationGap(row: ValuationRow): string {
  if (row.vsGroup == null) return row.note ?? "Sin dato";
  return formatPct(row.vsGroup * 100, 0) + " vs " + GROUP_LABEL[row.group];
}

/** Rubro del token: para ubicarlo rápido cuando sale una noticia del sector. */
export function SectorTag({ sector }: { sector: string }) {
  return <span className="sector-tag">{sector}</span>;
}

function money(value: number | null): string {
  return value == null ? "—" : formatUsdMillions(value);
}

interface ValuationTableProps {
  data: ValuationPayload | null;
  loading: boolean;
  error: string | null;
  onOpenToken: (ticker: string) => void;
}

export function ValuationTable({ data, loading, error, onOpenToken }: ValuationTableProps) {
  const stamp = data
    ? new Date(data.generatedAt).toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <section className="val-block">
      <div className="val-head">
        <h2>Valuación: market cap vs revenue</h2>
        <span className="val-stamp">
          {loading ? "Actualizando…" : stamp ? "Actualizado " + stamp : ""}
        </span>
      </div>
      <p className="val-note">
        P/S = market cap ÷ revenue de los últimos 12 meses: cuántos años de ingresos
        paga el mercado. Cada token se compara con la mediana de su grupo —
        redes (L1/L2){" "}
        <b>{data?.medians.red != null ? formatMultiple(data.medians.red) : "—"}</b>, apps{" "}
        <b>{data?.medians.app != null ? formatMultiple(data.medians.app) : "—"}</b>. Más
        bajo que sus pares = barato. Se recalcula con cada escaneo.
      </p>
      {error ? <p className="err">{error}</p> : null}
      {data?.failed.length ? (
        <p className="val-note val-warn">Falló: {data.failed.join(", ")}</p>
      ) : null}

      <div className="table-wrap val-table-wrap">
        <table className="val-table">
          <thead>
            <tr>
              <th>Token</th>
              <th>Rubro</th>
              <th>Veredicto</th>
              <th>P/S</th>
              <th>Market cap</th>
              <th>Revenue 12m</th>
              <th>Ritmo 30d</th>
              <th>Al holder</th>
            </tr>
          </thead>
          <tbody>
            {(data?.rows ?? []).map((row) => {
              const pace =
                row.revenueRunM != null && row.revenue1yM
                  ? row.revenueRunM / row.revenue1yM - 1
                  : null;
              return (
                <tr key={row.ticker} className={`val-row-${row.band ?? "sin-dato"}`}>
                  <td>
                    <button type="button" className="val-ticker" onClick={() => onOpenToken(row.ticker)}>
                      {row.ticker}
                    </button>
                  </td>
                  <td>
                    <SectorTag sector={row.sector} />
                  </td>
                  <td className="val-verdict">
                    <b>{row.bandLabel}</b>
                    <small>{valuationGap(row)}</small>
                  </td>
                  <td>{row.ps == null ? "—" : formatMultiple(row.ps)}</td>
                  <td>{money(row.mcapM)}</td>
                  <td>{money(row.revenue1yM)}</td>
                  <td>
                    {money(row.revenueRunM)}
                    {pace != null && Math.abs(pace) >= 0.1 ? (
                      <small className={pace > 0 ? "tone-up" : "tone-down"}>
                        {" "}
                        {pace > 0 ? "↑" : "↓"}
                      </small>
                    ) : null}
                  </td>
                  <td>{money(row.holders1yM)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!data && !error ? <p className="val-note">Cargando valuación…</p> : null}
      <p className="val-note val-source">
        Revenue = lo que se queda el protocolo o la red (DefiLlama); "al holder" es la
        parte que llega al token (buybacks, staking, quema). Ritmo 30d = último mes
        llevado a un año, ↑ si va por encima de los 12 meses. Market cap: CoinGecko.
        Barato no es señal de compra: un negocio que se achica también da P/S bajo.
      </p>
    </section>
  );
}
