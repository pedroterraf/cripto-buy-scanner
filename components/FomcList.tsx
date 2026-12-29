"use client";

import { useMemo } from "react";
import { formatShortDate } from "@/lib/format";
import { FOMC_MEETINGS } from "@/lib/liquidity-config";

/** "8-9 de diciembre" o "30 de abril - 1 de mayo" cuando cruza de mes. */
function meetingRange(start: string, end: string): string {
  const from = new Date(start + "T00:00:00Z");
  const to = new Date(end + "T00:00:00Z");
  const month = (date: Date) =>
    date.toLocaleDateString("es-AR", { month: "long", timeZone: "UTC" });
  const day = (date: Date) => String(date.getUTCDate());
  if (from.getUTCMonth() === to.getUTCMonth()) {
    return day(from) + "–" + day(to) + " de " + month(to);
  }
  return day(from) + " de " + month(from) + " – " + day(to) + " de " + month(to);
}

/** Próximas reuniones en las que la Fed decide la tasa. */
export function FomcList() {
  const upcoming = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return FOMC_MEETINGS.filter((meeting) => meeting.end >= today).slice(0, 5);
  }, []);
  return (
    <>
      {upcoming.length ? null : (
        <p className="liq-note liq-fomc-empty">
          Se acabó el calendario cargado. La Fed publica el del año siguiente en
          federalreserve.gov; se actualiza en lib/liquidity-config.ts.
        </p>
      )}
      <ul className="liq-fomc">
        {upcoming.map((meeting) => (
          <li key={meeting.start}>
            <b>{formatShortDate(meeting.end)}</b>
            {meeting.projections ? <em>con proyecciones</em> : null}
            <span>Reunión {meetingRange(meeting.start, meeting.end)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
