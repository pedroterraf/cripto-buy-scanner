// Piezas que comparten Crash, Fed e Índices.

import { Sparkline } from "@/components/Sparkline";
import { formatShortDate } from "@/lib/format";
import type { CrashIndicator, RegimeRule } from "@/lib/types";

const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧"];

/**
 * `bad` = cumplirse es mala noticia (aceleradores, la divergencia);
 * si no, cumplirse compra tiempo (retrasadores).
 */
export function SignalRule({ rule, bad }: { rule: RegimeRule; bad: boolean }) {
  const state = rule.met == null ? "unknown" : rule.met ? (bad ? "bad" : "good") : "unmet";
  const mark = rule.met == null ? "—" : rule.met ? "✓" : "✗";
  return (
    <li className={`rule crash-rule-${state}`}>
      <span className="rule-mark" aria-hidden="true">
        {mark}
      </span>
      <span className="rule-label">{rule.label}</span>
      <span className="rule-detail">{rule.detail}</span>
    </li>
  );
}

/** `index` numera la tarjeta; sin él va sin número. */
export function IndicatorCard({ indicator, index }: { indicator: CrashIndicator; index?: number }) {
  return (
    <article className={`liq-card crash-card crash-${indicator.status}`}>
      <header className="liq-card-head">
        <h3>
          {index == null ? null : (
            <span className="crash-num" aria-hidden="true">
              {CIRCLED[index] ?? ""}{" "}
            </span>
          )}
          {indicator.label}
        </h3>
        <span className="liq-date">
          {indicator.error ? "sin datos" : indicator.date ? formatShortDate(indicator.date) : "—"}
        </span>
      </header>

      <div className="crash-value-row">
        <p className="liq-value">{indicator.value}</p>
        <span className="crash-status">{indicator.statusLabel}</span>
      </div>

      {indicator.error ? (
        <p className="liq-off-note">{indicator.error}</p>
      ) : (
        <>
          <Sparkline points={indicator.spark} inverted={indicator.inverted} />
          <p className="crash-note">{indicator.note}</p>
          {indicator.history ? <p className="liq-hint">{indicator.history}</p> : null}
        </>
      )}

      <p className="liq-source">
        {indicator.source}
        {indicator.manual ? " · editar en lib/crash-config.ts" : ""}
      </p>
    </article>
  );
}
