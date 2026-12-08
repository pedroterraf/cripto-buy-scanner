"use client";

import { SectorTag, valuationGap } from "@/components/ValuationTable";
import { formatMultiple, formatPrice, formatZoneRange } from "@/lib/format";
import { PROJECT_META } from "@/lib/valuation-config";
import type { ScanRow, ValuationRow } from "@/lib/types";

const STAR_SLOTS = [1, 2, 3, 4, 5] as const;

interface TokenCardProps {
  row: ScanRow;
  selected: boolean;
  onSelect: (row: ScanRow) => void;
  onOpenDossier: (ticker: string) => void;
  valuation: ValuationRow | null;
}

export function TokenCard({
  row,
  selected,
  onSelect,
  onOpenDossier,
  valuation,
}: TokenCardProps) {
  const sellFinal = row.sellLevel === "TP3";
  const sector = PROJECT_META[row.ticker]?.sector;
  return (
    <article
      className={`card ${row.status}${sellFinal ? " sell-final" : ""}${row.belowLadder ? " below" : ""}${selected ? " open" : ""}`}
      data-ticker={row.ticker}
    >
      <button
        type="button"
        className="card-main"
        aria-label={`${row.ticker}, ${row.stars} de 5, abrir gráfico semanal`}
        onClick={() => onSelect(row)}
      >
        <div className="card-top">
          <span className="ticker">
            {row.ticker}
            <span className="stars" aria-hidden="true">
              {STAR_SLOTS.map((slot) => (
                <span key={slot} className={slot <= row.stars ? "on" : "off"}>
                  ★
                </span>
              ))}
            </span>
            {sector ? <SectorTag sector={sector} /> : null}
          </span>
          <span className="spot">{formatPrice(row.spot, row.digits)}</span>
        </div>
        <div className="status-row">
          <span>{row.badge}</span>
          <span>{row.fill}</span>
        </div>
        {valuation ? (
          <div className={`val-line val-row-${valuation.band ?? "sin-dato"}`}>
            <b>{valuation.bandLabel}</b>
            <span>
              {valuation.ps != null ? "P/S " + formatMultiple(valuation.ps) + " · " : ""}
              {valuationGap(valuation)}
            </span>
          </div>
        ) : null}
        <div className="prices">
          {row.status === "sell"
            ? row.token.tps.map((tp) => (
                <span
                  key={tp.label}
                  className={`chip${row.sellLevel === tp.label ? " active" : ""}`}
                >
                  <b>{tp.label}</b>
                  {formatPrice(tp.price, row.digits)}
                </span>
              ))
            : row.token.zones.map((zone) => (
                <span
                  key={zone.label + zone.low}
                  className={`chip${row.active === zone ? " active" : ""}`}
                >
                  <b>
                    {zone.label} · {zone.pct}%
                  </b>
                  {formatZoneRange(zone, row.digits)}
                </span>
              ))}
        </div>
      </button>
      <div className="card-foot">
        <p className="hint">{row.detail} Tocá para el semanal.</p>
        <button
          type="button"
          className="dossier-btn"
          aria-label={`${row.ticker}, abrir fundamentos`}
          onClick={() => onOpenDossier(row.ticker)}
        >
          <span aria-hidden="true">i</span>
        </button>
      </div>
    </article>
  );
}
