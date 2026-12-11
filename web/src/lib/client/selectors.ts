/**
 * Pure read helpers over a StaffSnapshot. No React; safe anywhere.
 */
import { tableLabelOf } from "@/lib/domain/scoring";
import { ms } from "@/lib/domain/time";
import type {
  Alert,
  Area,
  Guest,
  ID,
  LocalDate,
  LocationConfig,
  Reservation,
  ReservationStatus,
  StaffSnapshot,
  Table,
  TableHold,
  TableState,
  Visit,
  WaitlistEntry,
} from "@/lib/domain/types";

type Snap = StaffSnapshot;

const byStart = (a: Reservation, b: Reservation) => ms(a.startsAt) - ms(b.startsAt) || a.id.localeCompare(b.id);

/** Reservations on a calendar date (location time), earliest first. Optionally only some statuses. */
export function reservationsForDate(snap: Snap, date: LocalDate, statuses?: readonly ReservationStatus[]): Reservation[] {
  return snap.reservations
    .filter((r) => r.date === date && (!statuses || statuses.includes(r.status)))
    .sort(byStart);
}

/** booked / confirmed / arrived reservations on a date, earliest first. */
export function upcomingReservations(snap: Snap, date: LocalDate = snap.today): Reservation[] {
  return reservationsForDate(snap, date, ["booked", "confirmed", "arrived"]);
}

export function reservationById(snap: Snap, id: ID | null | undefined): Reservation | null {
  return id ? (snap.reservations.find((r) => r.id === id) ?? null) : null;
}

export function guestById(snap: Pick<Snap, "guests">, id: ID | null | undefined): Guest | null {
  return id ? (snap.guests.find((g) => g.id === id) ?? null) : null;
}

export function tableById(snap: Snap | LocationConfig, id: ID | null | undefined): Table | null {
  const cfg = "config" in snap ? snap.config : snap;
  return id ? (cfg.tables.find((t) => t.id === id) ?? null) : null;
}

export function areaById(snap: Snap | LocationConfig, id: ID | null | undefined): Area | null {
  const cfg = "config" in snap ? snap.config : snap;
  return id ? (cfg.areas.find((a) => a.id === id) ?? null) : null;
}

/** "T5" or "T5 + T6"; "No table" for an empty list. Accepts a snapshot or a LocationConfig. */
export function tableLabel(snap: Snap | LocationConfig, tableIds: readonly ID[]): string {
  return tableLabelOf("config" in snap ? snap.config : snap, tableIds);
}

/** Tables currently locked for a reservation (falls back to the last assigned tables). */
export function tablesForReservation(snap: Snap, reservationId: ID): ID[] {
  const locked = snap.reservationTables.filter((l) => l.reservationId === reservationId).map((l) => l.tableId);
  if (locked.length) return locked;
  return snap.reservations.find((r) => r.id === reservationId)?.tableIds ?? [];
}

/** The party sitting at a table right now, if any. */
export function activeVisitForTable(snap: Snap, tableId: ID): Visit | null {
  return snap.visits.find((v) => v.status === "seated" && v.tableIds.includes(tableId)) ?? null;
}

export function activeVisits(snap: Snap): Visit[] {
  return snap.visits.filter((v) => v.status === "seated").sort((a, b) => ms(a.seatedAt) - ms(b.seatedAt));
}

export function visitById(snap: Snap, id: ID | null | undefined): Visit | null {
  return id ? (snap.visits.find((v) => v.id === id) ?? null) : null;
}

export function visitForReservation(snap: Snap, reservationId: ID): Visit | null {
  return snap.visits.find((v) => v.reservationId === reservationId && v.status === "seated") ?? null;
}

export function tableStateFor(snap: Snap, tableId: ID): TableState | null {
  return snap.tableStates.find((t) => t.tableId === tableId) ?? null;
}

/** Display name of a visit: guest name, else the stored name ("Walk-in"). */
export function visitName(snap: Snap, visit: Visit): string {
  const g = guestById(snap, visit.guestId);
  if (g) return `${g.firstName} ${g.lastName}`.trim();
  return visit.name || "Walk-in";
}

/** waiting + notified entries, oldest first (the live queue). */
export function activeWaitlist(snap: Snap): WaitlistEntry[] {
  return snap.waitlist
    .filter((w) => w.status === "waiting" || w.status === "notified")
    .sort((a, b) => ms(a.joinedAt) - ms(b.joinedAt) || a.id.localeCompare(b.id));
}

/** Active alerts, most severe then newest first. */
export function activeAlerts(snap: Snap): Alert[] {
  const rank = { critical: 0, warning: 1, info: 2 } as const;
  return snap.alerts
    .filter((a) => a.status === "active")
    .sort((a, b) => rank[a.severity] - rank[b.severity] || ms(b.createdAt) - ms(a.createdAt));
}

export function alertsForReservation(snap: Snap, reservationId: ID): Alert[] {
  return snap.alerts.filter((a) => a.status === "active" && a.reservationId === reservationId);
}

/** Unreleased holds that have not ended yet. */
export function activeHolds(snap: Snap): TableHold[] {
  const now = ms(snap.clock.now);
  return snap.holds.filter((h) => !h.releasedAt && ms(h.endsAt) > now);
}

/** Covers booked (not cancelled / no-show) on a date. */
export function coversForDate(snap: Snap, date: LocalDate = snap.today): number {
  return snap.reservations
    .filter((r) => r.date === date && r.status !== "cancelled" && r.status !== "no_show")
    .reduce((sum, r) => sum + r.partySize, 0);
}

/** Total seats of the active tables. */
export function totalSeats(snap: Snap | LocationConfig): number {
  const cfg = "config" in snap ? snap.config : snap;
  return cfg.tables.filter((t) => t.active).reduce((sum, t) => sum + t.maxSeats, 0);
}
