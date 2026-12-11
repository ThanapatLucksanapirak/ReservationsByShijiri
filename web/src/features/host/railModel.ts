/**
 * Rail lists: what goes in Upcoming / Seated / Done and in which order. PURE.
 */
import { MINUTE_MS, ms } from "@/lib/domain/time";
import { isNoShowDue } from "@/lib/domain/status";
import type { BookingRules, ID, LocalDate, Reservation, StaffSnapshot, Visit } from "@/lib/domain/types";
import { guestById, visitName } from "@/lib/client/selectors";
import { guestName } from "@/lib/client/format";
import { matchesSearch } from "./format";

const UPCOMING = ["booked", "confirmed", "arrived"] as const;
const DONE = ["finished", "cancelled", "no_show"] as const;

function onDate(snap: StaffSnapshot, date: LocalDate) {
  return snap.reservations.filter((r) => r.date === date && r.locationId === snap.config.location.id);
}

/** booked / confirmed / arrived: arrived pinned first, then by time (late ones stay at their time). */
export function upcomingList(snap: StaffSnapshot, date: LocalDate): Reservation[] {
  return onDate(snap, date)
    .filter((r) => (UPCOMING as readonly string[]).includes(r.status))
    .sort(
      (a, b) =>
        Number(b.status === "arrived") - Number(a.status === "arrived") ||
        ms(a.startsAt) - ms(b.startsAt) ||
        a.id.localeCompare(b.id),
    );
}

/** A booking is "due" for the row's Seat button this long before its time. */
export const SEAT_DUE_AHEAD_MIN = 30;

/**
 * The one action a reservation row shows, matched to the moment (H8):
 * - "seat"    arrived, or due within 30 min (Seat is the only filled button in the rail);
 * - "no_show" past the no-show grace and not here ("No-show?");
 * - null      later tonight, or another day: the time only, tap the row for actions.
 */
export function rowAction(
  r: Pick<Reservation, "status" | "startsAt">,
  nowMs: number,
  rules: Pick<BookingRules, "noShowGraceMin">,
  isToday: boolean,
): "seat" | "no_show" | null {
  if (!isToday) return null;
  if (r.status === "arrived") return "seat";
  if (r.status !== "booked" && r.status !== "confirmed") return null;
  if (isNoShowDue(r, nowMs, rules.noShowGraceMin)) return "no_show";
  return ms(r.startsAt) - nowMs <= SEAT_DUE_AHEAD_MIN * MINUTE_MS ? "seat" : null;
}

/** H10: payment is only flagged when it matters: a card is required and none is on file. */
export function missingCard(r: Pick<Reservation, "status" | "payment">): boolean {
  const active = r.status === "booked" || r.status === "confirmed" || r.status === "arrived";
  return active && r.payment.kind !== "none" && r.payment.status === "none";
}

export interface SeatedRow {
  visit: Visit;
  /** From snapshot.tableStates (negative = over). null when unknown. */
  minutesRemaining: number | null;
}

/** Current visits, soonest expected end first (over-turn on top). */
export function seatedList(snap: StaffSnapshot): SeatedRow[] {
  const remaining = new Map(snap.tableStates.map((s) => [s.visitId, s.minutesRemaining] as const));
  return snap.visits
    .filter((v) => v.status === "seated" && v.locationId === snap.config.location.id)
    .map((visit) => ({ visit, minutesRemaining: remaining.get(visit.id) ?? null }))
    .sort(
      (a, b) =>
        (a.minutesRemaining ?? Infinity) - (b.minutesRemaining ?? Infinity) ||
        ms(a.visit.expectedEndAt) - ms(b.visit.expectedEndAt) ||
        a.visit.id.localeCompare(b.visit.id),
    );
}

/** finished / cancelled / no_show, latest first. */
export function doneList(snap: StaffSnapshot, date: LocalDate): Reservation[] {
  return onDate(snap, date)
    .filter((r) => (DONE as readonly string[]).includes(r.status))
    .sort((a, b) => ms(b.startsAt) - ms(a.startsAt) || a.id.localeCompare(b.id));
}

/**
 * Keep the order the host is looking at while they interact: ids already shown keep
 * their place, new ids are appended in `next` order, ids that left are dropped.
 */
export function stableOrder(prev: readonly ID[], next: readonly ID[]): ID[] {
  const nextSet = new Set(next);
  const kept = prev.filter((id) => nextSet.has(id));
  const keptSet = new Set(kept);
  return [...kept, ...next.filter((id) => !keptSet.has(id))];
}

/** Reorder `items` to follow `order` (by id); items not in `order` keep their relative order at the end. */
export function applyOrder<T>(items: readonly T[], order: readonly ID[], idOf: (t: T) => ID): T[] {
  const pos = new Map(order.map((id, i) => [id, i] as const));
  return [...items]
    .map((item, i) => ({ item, i }))
    .sort((a, b) => (pos.get(idOf(a.item)) ?? order.length + a.i) - (pos.get(idOf(b.item)) ?? order.length + b.i))
    .map((x) => x.item);
}

export function reservationMatches(snap: StaffSnapshot, r: Reservation, query: string): boolean {
  const g = guestById(snap, r.guestId);
  return matchesSearch(query, { name: guestName(g, ""), phone: g?.phone, code: r.code });
}

export function visitMatches(snap: StaffSnapshot, v: Visit, query: string): boolean {
  const g = guestById(snap, v.guestId);
  return matchesSearch(query, { name: visitName(snap, v), phone: g?.phone });
}

/** Search across the whole date: every reservation (any status) plus walk-in visits. */
export function searchDate(
  snap: StaffSnapshot,
  date: LocalDate,
  query: string,
): { reservations: Reservation[]; walkIns: Visit[] } {
  if (!query.trim()) return { reservations: [], walkIns: [] };
  const reservations = onDate(snap, date)
    .filter((r) => reservationMatches(snap, r, query))
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt) || a.id.localeCompare(b.id));
  const walkIns =
    date === snap.today
      ? snap.visits.filter((v) => !v.reservationId && v.status === "seated" && visitMatches(snap, v, query))
      : [];
  return { reservations, walkIns };
}
