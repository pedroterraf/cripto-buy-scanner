"use client";

import { useEffect, useState } from "react";
import { formatPctLevel, formatPrice, formatShortDate, formatUsdMillions } from "@/lib/format";
import { RECESSION_LABEL } from "@/lib/stocks-sectors";
import type { StockPayout, StockProfile as Profile } from "@/lib/stocks-types";

const POLICY_LABEL: Record<NonNullable<StockPayout["policy"]>, string> = {
  ambas: "Dividendos y recompras",
  dividendos: "Dividendos",
  recompras: "Recompra acciones",
  ninguna: "Ni dividendos ni recompras",
};

const POLICY_TEXT: Record<NonNullable<StockPayout["policy"]>, string> = {
  ambas: "Te paga en efectivo y además compra acciones propias, que con el tiempo te deja una parte más grande de la empresa.",
  dividendos: "Reparte parte de lo que gana en efectivo entre los accionistas.",
  recompras: "No paga dividendos: usa la plata para comprar acciones propias. Si quedan menos en circulación, tu parte crece.",
  ninguna: "Se queda con todo para crecer, pagar deudas o juntar caja. Solo ganás si sube la acción.",
};

const money = (value: number) => formatUsdMillions(value / 1e6);
const percent = (value: number) => formatPctLevel(value * 100, 0);

function frequency(payments: number): string {
  if (payments >= 11) return "todos los meses";
  if (payments >= 3 && payments <= 5) return "cada 3 meses";
  if (payments === 2) return "en dos pagos";
  if (payments === 1) return "en un solo pago";
  return "en " + payments + " pagos";
}

function Payout({ payout }: { payout: StockPayout }) {
  const { policy, netIncome } = payout;
  const pays = policy === "ambas" || policy === "dividendos";
  // Si pagó pero Yahoo no trae el total, no se puede repartir la ganancia.
  const known = netIncome != null && (!pays || payout.dividends != null);
  const dividends = pays ? (payout.dividends ?? 0) : 0;
  const buybacks = payout.buybacks ?? 0;
  const kept = known ? netIncome - dividends - buybacks : 0;
  const rows: Array<[string, number]> = [
    ["Dividendos", dividends],
    ["Recompras", buybacks],
    ["Se queda en la empresa", Math.max(0, kept)],
  ];
  return (
    <>
      <p className="stk-answer">
        {policy ? POLICY_LABEL[policy] : "No paga dividendos; las recompras no se pudieron leer"}
      </p>
      {policy ? <p>{POLICY_TEXT[policy]}</p> : null}
      {payout.dividendPerShare > 0 ? (
        <p>
          Pagó US$ {formatPrice(payout.dividendPerShare, 2)} por acción en el último año
          {payout.incomplete ? "" : ", " + frequency(payout.paymentsPerYear)}: rinde {formatPctLevel(payout.dividendYield * 100, 1)} al precio de hoy.
          {payout.yearsPaying > 1 ? " Lleva al menos " + payout.yearsPaying + " años seguidos pagando." : ""}
          {payout.specialPerShare > 0
            ? " Además hubo un pago extraordinario de US$ " + formatPrice(payout.specialPerShare, 2) + ", que no suele repetirse."
            : ""}
        </p>
      ) : pays ? (
        <p>Los paga en su país: a la acción de EE.UU. todavía no le figura ninguno.</p>
      ) : payout.lastDividend ? (
        <p>El último dividendo fue el {formatShortDate(payout.lastDividend)}.</p>
      ) : null}
      {known && netIncome > 0 ? (
        <>
          <p>Ganó {money(netIncome)} en 12 meses y los usó así:</p>
          <ul className="stk-uses">
            {rows.map(([label, value]) => (
              <li key={label}>
                <span>{label}</span>
                <i aria-hidden="true">
                  <b style={{ width: Math.min(100, (value / netIncome) * 100) + "%" }} />
                </i>
                <strong>
                  {money(value)} · {percent(value / netIncome)}
                </strong>
              </li>
            ))}
          </ul>
          {kept < 0 ? <p>Repartió más de lo que ganó: la diferencia sale de la caja o de deuda.</p> : null}
        </>
      ) : null}
      {netIncome != null && netIncome <= 0 ? (
        <p>
          Perdió {money(-netIncome)} en 12 meses: no hay ganancia para repartir.
          {buybacks || dividends ? " Lo que repartió salió de la caja o de deuda." : ""}
        </p>
      ) : null}
      {payout.investment ? <p>Aparte, invirtió {money(payout.investment)} en equipos, edificios y tecnología.</p> : null}
      {payout.asOf ? <small>Yahoo Finance, 12 meses hasta el {formatShortDate(payout.asOf)}.</small> : null}
    </>
  );
}

/** Rubro, qué hace, cómo le va en una recesión y qué hace con lo que gana. */
export function StockProfile({ ticker }: { ticker: string }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    setProfile(null);
    setFailed(false);
    fetch("/api/acciones/" + encodeURIComponent(ticker) + "/perfil", { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("API " + response.status);
        setProfile((await response.json()) as Profile);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [ticker]);

  if (failed) return <p className="err">No pude leer a qué se dedica la empresa. Probá de nuevo en un rato.</p>;
  if (!profile) return <p className="stk-pending" role="status">Leyendo a qué se dedica…</p>;
  const { recession, payout, crises } = profile;
  const trade = [profile.sector, profile.industry].filter(Boolean).join(" · ");
  return (
    <div className="stk-profile">
      <section className="stk-about">
        <h3>Qué hace</h3>
        <p className="stk-answer">{trade ? "Rubro: " + trade : "Rubro sin dato"}</p>
        {profile.about ? (
          <p lang={profile.aboutLanguage}>{profile.about}</p>
        ) : (
          <p>No encontré una descripción de esta empresa.</p>
        )}
        {profile.about && profile.aboutLanguage === "en" ? (
          <small>Descripción de Finviz, en inglés: no está en la lista.</small>
        ) : null}
      </section>
      <section>
        <h3>En una recesión</h3>
        {recession ? (
          <>
            <p className={"stk-answer stk-rec-" + recession.level}>{RECESSION_LABEL[recession.level]}</p>
            <p>{recession.why}</p>
          </>
        ) : (
          <p>No conozco el rubro, así que no puedo decirlo.</p>
        )}
        {crises.length ? (
          <>
            <p>Cuánto llegó a caer la acción:</p>
            <ul className="stk-crises">
              {crises.map((item) => (
                <li key={item.label}>
                  <span>{item.label}</span>
                  <strong>{percent(item.fall)}</strong>
                  <small>S&P 500 {percent(item.market)}</small>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <small>
          Es una guía general según el rubro, no un pronóstico.
          {crises.length ? "" : " No cotizaba en las crisis de 2008 y 2020, o no hay datos."}
        </small>
      </section>
      <section>
        <h3>Qué hace con las ganancias</h3>
        {payout ? <Payout payout={payout} /> : <p>No pude leer los dividendos ni las recompras.</p>}
      </section>
    </div>
  );
}
