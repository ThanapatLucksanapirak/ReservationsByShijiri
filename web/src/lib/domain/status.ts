/**
 * Live table states + status transition tables. PURE.
 */
import { turnMinutes } from "./scoring";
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

/** Statuses of a booking that still owns its table (not seated, not released, not a no-show). */
const UNRESOLVED: readonly ReservationStatus[] = ["booked", "confirmed", "arrived"];

/**
 * Minutes a table must be free for to count as "open": the shortest turn of any party
 * that fits it (its smallest party, turns grow with size) plus the reset buffer.
 * A gap shorter than this cannot take a party, so it is not offered as open.
 */
export function shortestUsefulGapMin(cfg: LocationConfig, minSeats: number): number {
  return turnMinutes(cfg.turnTimeRules, Math.max(1, minSeats)) + Math.max(0, cfg.bookingRules.bufferMin);
}

/**
 * One state per table of the location (in config order):
 *   inactive      table switched off
 *   seated        a party is there, within its turn
 *   over_time     a party is there past its expected end (minutesRemaining < 0)
 *   held          an unreleased hold is running now, or starts within 6 h and the
 *                 gap before it is shorter than the shortest useful turn
 *   reserved_soon a booking owns the table now (started, not yet seated / released /
 *                 marked no-show: late bookings keep their table however late), or the
 *                 next booking starts before the shortest turn that fits the table
 *                 could finish ("free until X")
 *   open          free now for at least the shortest turn that fits the table. When a
 *                 hold comes after, freeUntilKind is "hold" ("Open until 8:00 · held after").
 */
export function deriveTableStates(cfg: LocationConfig, state: EngineState, now: ISODateTime | number): TableState[] {
  const nowMs = ms(now);
  const locationId = cfg.location.id;
  const byId = new Map(state.reservations.map((r) => [r.id, r] as const));
  const seatedReservations = new Set(
    state.reservations.filter((r) => r.locationId === locationId && r.status === "seated").map((r) => r.id),
  );
  // A started lock whose booking is still unresolved keeps the table, past its end time too.
  const stillOwned = (reservationId: string, startsAt: string) => {
    const r = byId.get(reservationId);
    return !!r && UNRESOLVED.includes(r.status) && ms(startsAt) <= nowMs;
  };
  const visits = state.visits.filter((v) => v.locationId === locationId && v.status === "seated");
  const locks = state.reservationTables
    .filter(
      (l) =>
        l.locationId === locationId &&
        !seatedReservations.has(l.reservationId) &&
        (ms(l.endsAt) > nowMs || stillOwned(l.reservationId, l.startsAt)),
    )
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
  const holds = state.holds
    .filter((h) => h.locationId === locationId && !h.releasedAt && ms(h.endsAt) > nowMs)
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));

  return cfg.tables.map((table): TableState => {
    const visit = visits.find((v) => v.tableIds.includes(table.id)) ?? null;
    const nextLock = locks.find((l) => l.tableId === table.id) ?? null;
    const hold = holds.find((h) => h.tableId === table.id) ?? null;

    // Next thing that needs the table after now.
    const futureLock = locks.find((l) => l.tableId === table.id && ms(l.startsAt) > nowMs);
    const lockAt = futureLock ? ms(futureLock.startsAt) : null;
    const holdAt = hold && ms(hold.startsAt) > nowMs ? ms(hold.startsAt) : null;
    const firstAt = [lockAt, holdAt].filter((x): x is number => x !== null);
    const freeUntilMs = firstAt.length ? Math.min(...firstAt) : null;
    const freeUntil = freeUntilMs === null ? null : new Date(freeUntilMs).toISOString();
    const freeUntilKind: TableState["freeUntilKind"] =
      freeUntilMs === null ? null : holdAt !== null && holdAt === freeUntilMs ? "hold" : "reservation";

    const base: TableState = {
      tableId: table.id,
      status: "open",
      visitId: visit?.id ?? null,
      minutesRemaining: null,
      nextReservationId: nextLock?.reservationId ?? null,
      nextReservationAt: nextLock?.startsAt ?? null,
      freeUntil,
      freeUntilKind,
      holdId: hold?.id ?? null,
    };
    if (!table.active) return { ...base, status: "inactive" };
    if (visit) {
      const remaining = Math.ceil((ms(visit.expectedEndAt) - nowMs) / MINUTE_MS);
      return { ...base, status: remaining < 0 ? "over_time" : "seated", minutesRemaining: remaining };
    }
    // A hold that is already running.
    if (hold && ms(hold.startsAt) <= nowMs) return { ...base, status: "held" };
    // A booking that owns the table now (due, late or arrived and not seated).
    if (nextLock && ms(nextLock.startsAt) <= nowMs) return { ...base, status: "reserved_soon" };
    // Free now: open only when the gap can take the shortest turn that fits this table.
    const gapOk =
      freeUntilMs === null || freeUntilMs - nowMs >= shortestUsefulGapMin(cfg, table.minSeats) * MINUTE_MS;
    if (gapOk) return base;
    if (freeUntilKind === "hold" && hold && ms(hold.startsAt) - nowMs <= HOLD_VISIBLE_AHEAD_MIN * MINUTE_MS) {
      return { ...base, status: "held" };
    }
    return { ...base, status: "reserved_soon" };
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
  kitchen_told: ["booked", "confirmed", "arrived", "seated"],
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
