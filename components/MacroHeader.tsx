"use client";

import type { ServerDataState } from "@/lib/use-server-data";

/** Título, hora del dato y botón Actualizar. */
export function MacroHeader({ title, state }: { title: string; state: ServerDataState<{ generatedAt: string }> }) {
  const { data, loading, reload } = state;
  const stamp = data
    ? "Actualizado " +
      new Date(data.generatedAt).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : loading
      ? "Cargando…"
      : "Sin datos";
  return (
    <header className="topbar">
      <div>
        <h1>{title}</h1>
        <div className="stamp">{stamp}</div>
      </div>
      <button
        className={`scan${loading ? " scanning" : ""}`}
        type="button"
        disabled={loading}
        aria-busy={loading}
        onClick={() => void reload()}
      >
        <span className="scan-label">Actualizar</span>
        <span className="scan-loader" aria-hidden="true" />
      </button>
    </header>
  );
}
