/**
 * Live table states + status transition tables. PURE.
 */
import { MINUTE_MS, ms } from "./time";
import type {
  EngineState,
  ISODateTime,
  LocationConfig,
  Reservation,
  ReservationAction,
  ReservationStatus,
  TableState,
  WaitlistStatus,
} from "./types";

/** A hold shows on the floor ("held") from this long before it starts. */
export const HOLD_VISIBLE_AHEAD_MIN = 6 * 60;

/**
 * One state per table of the location (in config order):
 *   inactive      table switched off
 *   seated        a party is there, within its turn
 *   over_time     a party is there past its expected end (minutesRemaining < 0)
 *   held          an unreleased hold is running or starts within 6 h
 *   reserved_soon the next reservation lock starts within conflictLookaheadMin
 *                 (or already started and the party has not been seated)
 *   open          otherwise
 */
export function deriveTableStates(cfg: LocationConfig, state: EngineState, now: ISODateTime | number): TableState[] {
  const nowMs = ms(now);
  const locationId = cfg.location.id;
  const lookaheadMs = cfg.bookingRules.conflictLookaheadMin * MINUTE_MS;
  const seatedReservations = new Set(
    state.reservations.filter((r) => r.locationId === locationId && r.status === "seated").map((r) => r.id),
  );
  const visits = state.visits.filter((v) => v.locationId === locationId && v.status === "seated");
  const locks = state.reservationTables
    .filter((l) => l.locationId === locationId && !seatedReservations.has(l.reservationId) && ms(l.endsAt) > nowMs)
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
  const holds = state.holds
    .filter((h) => h.locationId === locationId && !h.releasedAt && ms(h.endsAt) > nowMs)
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));

  return cfg.tables.map((table): TableState => {
    const visit = visits.find((v) => v.tableIds.includes(table.id)) ?? null;
    const nextLock = locks.find((l) => l.tableId === table.id) ?? null;
    const hold = holds.find((h) => h.tableId === table.id) ?? null;

    // Next thing that needs the table after now.
    const upcoming: number[] = [];
    const futureLock = locks.find((l) => l.tableId === table.id && ms(l.startsAt) > nowMs);
    if (futureLock) upcoming.push(ms(futureLock.startsAt));
    if (hold && ms(hold.startsAt) > nowMs) upcoming.push(ms(hold.startsAt));
    const freeUntil = upcoming.length ? new Date(Math.min(...upcoming)).toISOString() : null;

    const base: TableState = {
      tableId: table.id,
      status: "open",
      visitId: visit?.id ?? null,
      minutesRemaining: null,
      nextReservationId: nextLock?.reservationId ?? null,
      nextReservationAt: nextLock?.startsAt ?? null,
      freeUntil,
      holdId: hold?.id ?? null,
    };
    if (!table.active) return { ...base, status: "inactive" };
    if (visit) {
      const remaining = Math.ceil((ms(visit.expectedEndAt) - nowMs) / MINUTE_MS);
      return { ...base, status: remaining < 0 ? "over_time" : "seated", minutesRemaining: remaining };
    }
    if (hold && ms(hold.startsAt) - nowMs <= HOLD_VISIBLE_AHEAD_MIN * MINUTE_MS) {
      // A reservation due before the hold still wins the "reserved soon" colour.
      if (!(nextLock && ms(nextLock.startsAt) - nowMs <= lookaheadMs && ms(nextLock.startsAt) < ms(hold.startsAt))) {
        return { ...base, status: "held" };
      }
    }
    if (nextLock && ms(nextLock.startsAt) - nowMs <= lookaheadMs) return { ...base, status: "reserved_soon" };
    return base;
  });
}

// ------------------------------------------------------------- transitions

/** Which reservation statuses each staff action may start from. */
export const RESERVATION_TRANSITIONS: Record<ReservationAction, readonly ReservationStatus[]> = {
  confirm: ["booked"],
  arrive: ["booked", "confirmed"],
  seat: ["booked", "confirmed", "arrived"],
  move: ["booked", "confirmed", "arrived", "seated"],
  finish: ["seated"],
  no_show: ["booked", "confirmed"],
  cancel: ["booked", "confirmed", "arrived"],
  /** seated -> arrived only while the visit is still open (checked by the command). */
  undo: ["cancelled", "no_show", "arrived", "seated"],
  update: ["booked", "confirmed", "arrived", "seated"],
  charge_fee: ["cancelled", "no_show"],
  waive_fee: ["cancelled", "no_show"],
};

export function canReservationAction(status: ReservationStatus, action: ReservationAction): boolean {
  return RESERVATION_TRANSITIONS[action]?.includes(status) ?? false;
}

/** Status after the action (undo depends on the previous status). */
export function nextReservationStatus(
  r: Pick<Reservation, "status" | "previousStatus">,
  action: ReservationAction,
): ReservationStatus {
  switch (action) {
    case "confirm":
      return "confirmed";
    case "arrive":
      return "arrived";
    case "seat":
      return "seated";
    case "finish":
      return "finished";
    case "no_show":
      return "no_show";
    case "cancel":
      return "cancelled";
    case "undo": {
      const prev = r.previousStatus;
      if (r.status === "seated") return "arrived";
      if (r.status === "arrived") return prev === "confirmed" ? "confirmed" : "booked";
      return prev === "confirmed" ? "confirmed" : "booked";
    }
    default:
      return r.status;
  }
}

export type WaitlistAction = "notify" | "seat" | "leave" | "requeue" | "update";

export const WAITLIST_TRANSITIONS: Record<WaitlistAction, readonly WaitlistStatus[]> = {
  notify: ["waiting"],
  seat: ["waiting", "notified"],
  leave: ["waiting", "notified"],
  requeue: ["left", "notified"],
  update: ["waiting", "notified"],
};

export function canWaitlistAction(status: WaitlistStatus, action: WaitlistAction): boolean {
  return WAITLIST_TRANSITIONS[action]?.includes(status) ?? false;
}

export const ACTIVE_RESERVATION_STATUSES: readonly ReservationStatus[] = ["booked", "confirmed", "arrived", "seated"];
export const UPCOMING_RESERVATION_STATUSES: readonly ReservationStatus[] = ["booked", "confirmed", "arrived"];

/** Minutes a not-yet-arrived reservation is past its start (0 when on time or already here). */
export function minutesLate(r: Pick<Reservation, "status" | "startsAt">, now: ISODateTime | number): number {
  if (r.status !== "booked" && r.status !== "confirmed") return 0;
  return Math.max(0, Math.floor((ms(now) - ms(r.startsAt)) / MINUTE_MS));
}

/** "Late" is not a status: booked/confirmed and at least lateAlertMin past the start. */
export function isLate(
  r: Pick<Reservation, "status" | "startsAt">,
  now: ISODateTime | number,
  lateAlertMin: number,
): boolean {
  return (r.status === "booked" || r.status === "confirmed") && ms(now) - ms(r.startsAt) >= lateAlertMin * MINUTE_MS;
}

/** Past the no-show grace period (the host should be prompted). */
export function isNoShowDue(
  r: Pick<Reservation, "status" | "startsAt">,
  now: ISODateTime | number,
  noShowGraceMin: number,
): boolean {
  return (r.status === "booked" || r.status === "confirmed") && ms(now) - ms(r.startsAt) >= noShowGraceMin * MINUTE_MS;
}
