"use client";

import Link from "next/link";
import { corePassed, Grade, STATUS_MARK, STATUS_TEXT, Verdict } from "@/components/StockParts";
import { useStocks } from "@/components/StocksShell";
import { formatMultiple, formatPct } from "@/lib/format";
import { CORE_KEYS, CRITERIA, WATCHLIST } from "@/lib/stocks-config";
import type { StockRow } from "@/lib/stocks-types";

/** Ruta /acciones/fundamentales: todas contra los 6 fundamentales y los extras. */
export function StocksTable() {
  const { entries } = useStocks();
  const rows = WATCHLIST.map((ticker) => entries[ticker]?.row)
    .filter((row): row is StockRow => Boolean(row))
    .sort((a, b) => corePassed(b) - corePassed(a) || b.passed - a.passed || a.drawdown - b.drawdown);
  const pending = WATCHLIST.filter((ticker) => !entries[ticker]).length;
  return (
    <div className="project-view">
      <header className="topbar">
        <div>
          <h1>Fundamentales</h1>
          <div className="stamp">
            {pending ? "Faltan " + pending + " de " + WATCHLIST.length : rows.length + " acciones, de más a menos fundamentales"}
          </div>
        </div>
      </header>
      <div className="project-catalog">
        <div className="table-wrap val-table-wrap stk-table-wrap">
          <table className="val-table stk-table">
            <thead>
              <tr>
                <th>Acción</th>
                <th>Las 6</th>
                <th>Nota</th>
                <th>Extras</th>
                <th>Según extras</th>
                <th>Desde máx.</th>
                <th>P/E</th>
                {CRITERIA.map((item) => (
                  <th key={item.key} title={item.label + ": " + item.rule}>
                    {item.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.ticker}>
                  <td>
                    <Link className="val-ticker" href={"/acciones/" + row.ticker} prefetch={false}>
                      {row.ticker}
                    </Link>
                  </td>
                  <td>
                    {corePassed(row)}/{CORE_KEYS.length}
                  </td>
                  <td>
                    <Grade row={row} />
                  </td>
                  <td>
                    {row.passed}/{row.measured}
                  </td>
                  <td>
                    <Verdict row={row} />
                  </td>
                  <td>{formatPct(row.drawdown * 100, 0)}</td>
                  <td>{row.pe == null ? "—" : formatMultiple(row.pe)}</td>
                  {row.criteria.map((item) => (
                    <td key={item.key} className={"stk-is-" + item.status} title={item.detail}>
                      <span className="stk-mark" role="img" aria-label={STATUS_TEXT[item.status]}>
                        {STATUS_MARK[item.status]}
                      </span>{" "}
                      {item.value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
