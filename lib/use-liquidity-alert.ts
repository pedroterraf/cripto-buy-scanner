"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildAlert,
  readSeen,
  writeSeen,
  type LiquidityAlert,
} from "@/lib/liquidity-alert";
import type { LiquidityPayload } from "@/lib/types";

export type NotifyPermission = NotificationPermission | "unsupported";

export interface LiquidityAlertState {
  alert: LiquidityAlert | null;
  /**
   * Da por visto el aviso actual y muestra el siguiente si había otro en
   * espera. Con `all` da por visto todo (se abrió la pestaña Liquidez).
   */
  dismiss: (all?: boolean) => void;
  permission: NotifyPermission;
  requestPermission: () => void;
}

function currentPermission(): NotifyPermission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export function useLiquidityAlert(data: LiquidityPayload | null): LiquidityAlertState {
  const [alert, setAlert] = useState<LiquidityAlert | null>(null);
  const [permission, setPermission] = useState<NotifyPermission>("unsupported");
  const notifiedRef = useRef<string | null>(null);

  useEffect(() => {
    setPermission(currentPermission());
  }, []);

  useEffect(() => {
    if (!data) return;
    setAlert(buildAlert(data, readSeen()));
  }, [data]);

  // Una notificación por aviso: el id lleva la fecha del dato, así que un
  // reporte ya notificado no vuelve a sonar aunque se recargue la app.
  useEffect(() => {
    if (!alert || permission !== "granted") return;
    if (notifiedRef.current === alert.id) return;
    notifiedRef.current = alert.id;
    try {
      new Notification(alert.title, { body: alert.detail, tag: alert.id, icon: "/icon.png" });
    } catch {
      return;
    }
  }, [alert, permission]);

  const dismiss = useCallback(
    (all = false) => {
      if (!data) {
        setAlert(null);
        return;
      }
      writeSeen(data, alert, all);
      setAlert(all ? null : buildAlert(data, readSeen()));
    },
    [data, alert],
  );

  const requestPermission = useCallback(() => {
    if (!("Notification" in window)) return;
    void Notification.requestPermission().then(setPermission);
  }, []);

  return { alert, dismiss, permission, requestPermission };
}
