"use client";

import { useMemo } from "react";
import { activeAlerts, useClockReady, useNowMinute, useStaffSnapshot } from "@/lib/client";
import { ms } from "@/lib/domain/time";
import type { Alert, ISODateTime, StaffSnapshot } from "@/lib/domain/types";
import { sortAlerts } from "./engine";

export interface AlertsView {
  snap: StaffSnapshot | undefined;
  now: ISODateTime;
  /** Active warning / critical (cards + bell count), most urgent first. */
  needsYou: Alert[];
  /** Active info alerts (ambient; never counted). hold_released included. */
  info: Alert[];
  /** Resolved / dismissed, newest first. */
  earlier: Alert[];
}

/** One sorted view of a location's alerts, shared by the bell, the sheet and the cards. */
export function useAlerts(locationId: string): AlertsView {
  const { data: snap } = useStaffSnapshot(locationId);
  const ready = useClockReady();
  const minute = useNowMinute();
  const now = ready ? minute.toISOString() : (snap?.clock.now ?? new Date(0).toISOString());
  return useMemo(() => {
    if (!snap) return { snap, now, needsYou: [], info: [], earlier: [] };
    const active = activeAlerts(snap);
    const needsYou = sortAlerts(
      active.filter((a) => a.severity !== "info" && a.kind !== "hold_released"),
      snap,
      now,
    );
    const info = sortAlerts(
      active.filter((a) => a.severity === "info" || a.kind === "hold_released"),
      snap,
      now,
    );
    const earlier = snap.alerts
      .filter((a) => a.status !== "active")
      .sort((a, b) => ms(b.resolvedAt ?? b.createdAt) - ms(a.resolvedAt ?? a.createdAt));
    return { snap, now, needsYou, info, earlier };
  }, [snap, now]);
}
