"use client";

import { createContext, useContext } from "react";
import type { ID, LocalDate, Reservation, StaffSnapshot, Visit } from "@/lib/domain/types";
import type { ActionRunner } from "./useActionRunner";
import type { SeatIntent } from "./seatModel";

export type Detail = { kind: "reservation"; id: ID } | { kind: "table"; id: ID };

export interface SeatRequest {
  intent: SeatIntent;
  reservationId: ID | null;
  visitId: ID | null;
  partySize: number;
  name: string;
  /** move-booking: the booking's start (suggestions are computed for that time). */
  at?: string;
}

export interface HostContextValue {
  snap: StaffSnapshot;
  locationId: ID;
  tz: string;
  /** The calendar date being viewed (location zone). */
  date: LocalDate;
  isToday: boolean;
  /** Demo-clock now (minute resolution); 0 until the clock syncs. */
  nowMs: number;
  clockReady: boolean;
  runner: ActionRunner;
  detail: Detail | null;
  openDetail: (detail: Detail, origin?: HTMLElement | null) => void;
  closeDetail: () => void;
  seatActive: boolean;
  startSeat: (req: SeatRequest, origin?: HTMLElement | null) => void;
  /** Row / detail actions (each disables itself while pending). */
  arrive: (r: Reservation) => void;
  undo: (r: Reservation) => void;
  clearVisit: (v: Visit) => void;
  extendVisit: (v: Visit) => void;
  confirmNoShow: (r: Reservation) => void;
  confirmCancel: (r: Reservation) => void;
  openEdit: (r: Reservation) => void;
  openGuest: (guestId: ID) => void;
  /** Ids of the reservation / visit rows linked to the current selection (highlighted). */
  highlightIds: ReadonlySet<ID>;
}

const Ctx = createContext<HostContextValue | null>(null);

export const HostProvider = Ctx.Provider;

export function useHost(): HostContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHost must be used inside the host dashboard");
  return v;
}

/** Start a seat / move from a reservation or visit with the right intent. */
export function seatRequestFor(
  snap: StaffSnapshot,
  kind: "seat" | "move",
  r: Reservation | null,
  v: Visit | null,
  name: string,
): SeatRequest {
  if (kind === "seat" && r) return { intent: "seat", reservationId: r.id, visitId: null, partySize: r.partySize, name };
  if (v) return { intent: "move-visit", reservationId: v.reservationId, visitId: v.id, partySize: v.partySize, name };
  if (r && r.status === "seated") {
    const visit = snap.visits.find((x) => x.reservationId === r.id && x.status === "seated") ?? null;
    if (visit) return { intent: "move-visit", reservationId: r.id, visitId: visit.id, partySize: visit.partySize, name };
  }
  return {
    intent: "move-booking",
    reservationId: r?.id ?? null,
    visitId: null,
    partySize: r?.partySize ?? 2,
    name,
    at: r?.startsAt,
  };
}
