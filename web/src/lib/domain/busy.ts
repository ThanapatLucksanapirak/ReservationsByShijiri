/**
 * Table occupancy intervals ("what blocks a table when").
 * Sources: ReservationTable locks, seated Visits and unreleased TableHolds.
 * PURE.
 */
import { MINUTE_MS, ms } from "./time";
import type { EngineState, ID, ISODateTime, LocationConfig } from "./types";

export interface BusyInterval {
  tableId: ID;
  start: number; // epoch ms
  /** End INCLUDING the reset buffer (locks and visits). */
  end: number;
  kind: "lock" | "visit" | "hold";
  reservationId: ID | null;
  visitId: ID | null;
  holdId: ID | null;
}

export type BusyMap = Map<ID, BusyInterval[]>;

export interface BusyOptions {
  /** Leave out this reservation's own locks / visit (modify, move, seat). */
  ignoreReservationId?: ID | null;
  ignoreVisitId?: ID | null;
  /**
   * A seated party past its expected end still occupies the table. It is
   * treated as leaving at now + this many minutes (default 1: "occupied right
   * now, free for anything later", which is what availability wants).
   */
  overdueGraceMin?: number;
}

export function buildBusy(
  cfg: LocationConfig,
  state: EngineState,
  now: ISODateTime | number,
  opts: BusyOptions = {},
): BusyMap {
  const locationId = cfg.location.id;
  const nowMs = ms(now);
  const bufferMs = Math.max(0, cfg.bookingRules.bufferMin) * MINUTE_MS;
  const graceMs = (opts.overdueGraceMin ?? 1) * MINUTE_MS;
  const map: BusyMap = new Map();
  const push = (b: BusyInterval) => {
    const list = map.get(b.tableId);
    if (list) list.push(b);
    else map.set(b.tableId, [b]);
  };

  // Reservations that are physically seated are represented by their Visit.
  const seatedReservationIds = new Set<ID>();
  for (const v of state.visits) {
    if (v.locationId !== locationId || v.status !== "seated") continue;
    if (v.reservationId) seatedReservationIds.add(v.reservationId);
    if (opts.ignoreVisitId && v.id === opts.ignoreVisitId) continue;
    if (opts.ignoreReservationId && v.reservationId === opts.ignoreReservationId) continue;
    const end = Math.max(ms(v.expectedEndAt), nowMs + graceMs) + bufferMs;
    for (const tableId of v.tableIds) {
      push({
        tableId,
        start: ms(v.seatedAt),
        end,
        kind: "visit",
        reservationId: v.reservationId,
        visitId: v.id,
        holdId: null,
      });
    }
  }

  // One rule for late bookings (same as deriveTableStates): a booking that has started
  // and is not seated, released or marked no-show keeps its table, past its end too.
  const unresolved = new Set(
    state.reservations
      .filter((r) => r.locationId === locationId && (r.status === "booked" || r.status === "confirmed" || r.status === "arrived"))
      .map((r) => r.id),
  );
  for (const l of state.reservationTables) {
    if (l.locationId !== locationId) continue;
    if (opts.ignoreReservationId && l.reservationId === opts.ignoreReservationId) continue;
    if (seatedReservationIds.has(l.reservationId)) continue;
    const start = ms(l.startsAt);
    const owned = start <= nowMs && unresolved.has(l.reservationId);
    push({
      tableId: l.tableId,
      start,
      end: (owned ? Math.max(ms(l.endsAt), nowMs + graceMs) : ms(l.endsAt)) + bufferMs,
      kind: "lock",
      reservationId: l.reservationId,
      visitId: null,
      holdId: null,
    });
  }

  for (const h of state.holds) {
    if (h.locationId !== locationId || h.releasedAt) continue;
    push({
      tableId: h.tableId,
      start: ms(h.startsAt),
      end: ms(h.endsAt),
      kind: "hold",
      reservationId: null,
      visitId: null,
      holdId: h.id,
    });
  }

  for (const list of map.values()) list.sort((a, b) => a.start - b.start);
  return map;
}

/** First interval on any of the tables that overlaps [start, end). */
export function firstConflict(busy: BusyMap, tableIds: readonly ID[], start: number, end: number): BusyInterval | null {
  let found: BusyInterval | null = null;
  for (const id of tableIds) {
    const list = busy.get(id);
    if (!list) continue;
    for (const b of list) {
      if (b.start < end && start < b.end) {
        if (!found || b.start < found.start) found = b;
        break;
      }
    }
  }
  return found;
}

export function isFree(busy: BusyMap, tableIds: readonly ID[], start: number, end: number): boolean {
  return firstConflict(busy, tableIds, start, end) === null;
}

/** Earliest start of an interval beginning strictly after `after` on any of the tables. */
export function nextBusyStart(busy: BusyMap, tableIds: readonly ID[], after: number): number | null {
  let next: number | null = null;
  for (const id of tableIds) {
    const list = busy.get(id);
    if (!list) continue;
    for (const b of list) {
      if (b.start > after) {
        if (next === null || b.start < next) next = b.start;
        break;
      }
    }
  }
  return next;
}

/** Latest end of an interval that ended at or before `before` on ONE table. */
export function previousBusyEnd(busy: BusyMap, tableId: ID, before: number): number | null {
  const list = busy.get(tableId);
  if (!list) return null;
  let prev: number | null = null;
  for (const b of list) {
    if (b.end <= before && (prev === null || b.end > prev)) prev = b.end;
  }
  return prev;
}

/** Add an interval (used by the waitlist simulation). Keeps lists sorted. */
export function addBusy(busy: BusyMap, tableIds: readonly ID[], start: number, end: number): void {
  for (const tableId of tableIds) {
    const b: BusyInterval = { tableId, start, end, kind: "lock", reservationId: null, visitId: null, holdId: null };
    const list = busy.get(tableId);
    if (list) {
      list.push(b);
      list.sort((x, y) => x.start - y.start);
    } else busy.set(tableId, [b]);
  }
}
