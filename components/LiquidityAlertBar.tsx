"use client";

import type { LiquidityAlert } from "@/lib/liquidity-alert";

interface LiquidityAlertBarProps {
  alert: LiquidityAlert;
  onOpen: () => void;
  onDismiss: () => void;
}

/** Barra de aviso al tope de la app: aparece en cualquier pestaña, no solo en Liquidez. */
export function LiquidityAlertBar({ alert, onOpen, onDismiss }: LiquidityAlertBarProps) {
  return (
    <div className={`liq-alert liq-alert-${alert.level}`} role="status">
      <button className="liq-alert-main" type="button" onClick={onOpen}>
        <strong>{alert.title}</strong>
        <span>{alert.detail}</span>
      </button>
      <button
        className="liq-alert-close"
        type="button"
        onClick={onDismiss}
        aria-label="Descartar aviso de liquidez"
      >
        ×
      </button>
    </div>
  );
}
