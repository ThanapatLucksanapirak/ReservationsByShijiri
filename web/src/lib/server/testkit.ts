/**
 * Test helpers (vitest only; not imported by app code).
 */
import { zonedToUtc } from "@/lib/domain/time";
import type {
  EngineState,
  ID,
  ISODateTime,
  LocalDate,
  LocalTime,
  Location,
  LocationConfig,
  PublicCreateReservationBody,
  Reservation,
  ReservationStatus,
  ReservationTable,
  TableHold,
  Visit,
  WaitlistEntry,
} from "@/lib/domain/types";
import { emptyPayment } from "@/lib/domain/payment";
import { buildDefaultConfig } from "./seed";
import { createStore, type Store } from "./store";

export const TZ = "America/New_York";
/** A Friday. */
export const DAY: LocalDate = "2026-12-11";
/** Real clock used by test stores: 2026-12-11 10:00 in New York. The demo clock then starts at 17:40. */
export const REAL_NOW = Date.UTC(2026, 11, 11, 15, 0, 0);

export const at = (time: LocalTime, date: LocalDate = DAY, tz: string = TZ): ISODateTime => zonedToUtc(date, time, tz);

let tokenSeq = 0;
export function makeStore(): Store {
  return createStore({ realNow: () => REAL_NOW, randomToken: () => `testtoken${String(++tokenSeq).padStart(8, "0")}` });
}

export function testLocation(overrides: Partial<Location> = {}): Location {
  return {
    id: "loc_test",
    organizationId: "org_test",
    name: "Test Kitchen",
    isMock: true,
    active: true,
    address: "1 Test Way",
    phone: "(555) 010-0100",
    timeZone: TZ,
    currency: "USD",
    squareLocationId: null,
    ...overrides,
  };
}

/** The default layout (10 tables / 30 seats / 6 combinations) with no bookings. */
export function makeConfig(mutate?: (cfg: LocationConfig) => void, location: Location = testLocation()): LocationConfig {
  const cfg: LocationConfig = { location, ...buildDefaultConfig(location) };
  mutate?.(cfg);
  return cfg;
}

/** Keep only the named tables (and combinations fully inside them). */
export function onlyTables(cfg: LocationConfig, names: string[]): void {
  cfg.tables = cfg.tables.filter((t) => names.includes(t.name));
  const ids = new Set(cfg.tables.map((t) => t.id));
  cfg.combinations = cfg.combinations.filter((c) => c.tableIds.every((id) => ids.has(id)));
}

export const tid = (name: string): ID => `tbl_${name.toLowerCase()}`;

export function emptyState(): EngineState {
  return { reservations: [], reservationTables: [], visits: [], holds: [], waitlist: [] };
}

let seq = 0;
export function addBooking(
  state: EngineState,
  q: { tables: string[]; start: ISODateTime; minutes: number; party?: number; status?: ReservationStatus; locationId?: ID },
): Reservation {
  const id = `res_t${++seq}`;
  const locationId = q.locationId ?? "loc_test";
  const endsAt = new Date(Date.parse(q.start) + q.minutes * 60_000).toISOString();
  const r: Reservation = {
    id, locationId, guestId: "gst_t", code: `SHJ-T${seq}`, manageToken: `tok${seq}`, date: DAY,
    startsAt: q.start, endsAt, durationMin: q.minutes, partySize: q.party ?? 2,
    tableIds: q.tables.map(tid), combinationId: null, status: q.status ?? "booked", previousStatus: null,
    source: "online", occasion: "none", dietary: "", notes: "", staffNotes: "", smsConsent: false,
    policyConsent: null, payment: emptyPayment(), idempotencyKey: null, createdAt: q.start, updatedAt: q.start,
    arrivedAt: null, seatedAt: null, finishedAt: null, cancelledAt: null, cancelledBy: null,
  };
  state.reservations.push(r);
  if (r.status === "booked" || r.status === "confirmed" || r.status === "arrived") {
    for (const name of q.tables) {
      const lock: ReservationTable = {
        id: `lock_t${++seq}`, locationId, reservationId: id, tableId: tid(name), combinationId: null, startsAt: q.start, endsAt,
      };
      state.reservationTables.push(lock);
    }
  }
  return r;
}

export function addVisit(
  state: EngineState,
  q: { tables: string[]; seatedAt: ISODateTime; expectedEndAt: ISODateTime; party?: number },
): Visit {
  const v: Visit = {
    id: `vis_t${++seq}`, locationId: "loc_test", tableIds: q.tables.map(tid), guestId: null, reservationId: null,
    waitlistEntryId: null, source: "walk_in", name: "Walk-in", partySize: q.party ?? 2, status: "seated",
    seatedAt: q.seatedAt, expectedEndAt: q.expectedEndAt, finishedAt: null,
  };
  state.visits.push(v);
  return v;
}

export function addHold(state: EngineState, q: { table: string; start: ISODateTime; end: ISODateTime; released?: boolean }): TableHold {
  const h: TableHold = {
    id: `hold_t${++seq}`, locationId: "loc_test", tableId: tid(q.table), reason: "Test hold", startsAt: q.start, endsAt: q.end,
    releasedAt: q.released ? q.start : null, releasedBy: q.released ? "staff" : null,
  };
  state.holds.push(h);
  return h;
}

export function addWaiting(state: EngineState, q: { party: number; joinedAt: ISODateTime; status?: WaitlistEntry["status"] }): WaitlistEntry {
  const w: WaitlistEntry = {
    id: `wl_t${++seq}`, locationId: "loc_test", guestId: null, token: `wtok${seq}`, name: `Party ${seq}`, phone: null,
    partySize: q.party, notes: "", smsConsent: false, status: q.status ?? "waiting", leftReason: null,
    quotedMinLow: 0, quotedMinHigh: 0, quotedAt: q.joinedAt, joinedAt: q.joinedAt, notifiedAt: null, seatedAt: null,
    leftAt: null, visitId: null,
  };
  state.waitlist.push(w);
  return w;
}

let keySeq = 0;
/** A valid public booking body; override what the test cares about. */
export function bookingBody(overrides: Partial<PublicCreateReservationBody> = {}): PublicCreateReservationBody {
  keySeq += 1;
  return {
    idempotencyKey: `test-key-${keySeq}-${Math.random().toString(36).slice(2)}`,
    locationId: "loc_demo",
    startsAt: at("19:00", "2026-12-15"),
    partySize: 2,
    guest: { firstName: "Tess", lastName: "Tester", phone: `(555) 010-${String(1000 + keySeq).slice(-4)}`, email: `tess${keySeq}@example.com` },
    occasion: "none",
    dietary: "",
    notes: "",
    smsConsent: true,
    policyAgreed: true,
    mockPayment: { useTestCard: true },
    ...overrides,
  };
}
