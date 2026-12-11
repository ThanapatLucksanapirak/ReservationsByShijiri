/**
 * In-memory mock store. NOTHING is persistent: state lives in this process
 * (singleton on globalThis so it survives dev HMR) and is lost on restart.
 * "Now" always goes through the demo clock: now = realNow() + clock.offsetMs.
 */
import type {
  Alert,
  Area,
  AuditEntry,
  BookingRules,
  EngineState,
  Guest,
  ID,
  ISODateTime,
  Location,
  LocationConfig,
  Organization,
  OutboxMessage,
  PaymentRule,
  Reservation,
  ReservationTable,
  ServicePeriod,
  Table,
  TableCombination,
  TableHold,
  TurnTimeRule,
  Visit,
  WaitlistEntry,
} from "@/lib/domain/types";
import { notFound } from "./errors";
import { seedStore } from "./seed";

/** Bump when the Store shape changes so a hot-reloaded dev server reseeds. */
export const STORE_SCHEMA = 4;

export interface Store {
  schema: number;
  version: number;
  clock: { offsetMs: number; isReal: boolean };
  /** Monotonic id counter. */
  seq: number;
  /** Real wall clock (injectable in tests). */
  realNow: () => number;
  /** Random token source (injectable in tests). */
  randomToken: () => string;

  organization: Organization;
  locations: Location[];
  areas: Area[];
  tables: Table[];
  combinations: TableCombination[];
  servicePeriods: ServicePeriod[];
  turnTimeRules: TurnTimeRule[];
  bookingRules: BookingRules[];
  paymentRules: PaymentRule[];

  guests: Guest[];
  reservations: Reservation[];
  reservationTables: ReservationTable[];
  waitlist: WaitlistEntry[];
  visits: Visit[];
  holds: TableHold[];
  outbox: OutboxMessage[];
  alerts: Alert[];
  audit: AuditEntry[];

  /** "public:<key>" / "staff:<key>" -> the reservation it created + a fingerprint of the request. */
  idempotency: Map<string, { id: ID; fingerprint: string }>;
  /** visit id -> what a seated reservation looked like before "seat", so "undo" can put it back. */
  seatUndo: Map<ID, SeatUndo>;
  /** keys of queue_message rule effects already applied */
  appliedKeys: Set<string>;
}

/** Reservation state captured when it was seated (for undo while the visit is open). */
export interface SeatUndo {
  reservationId: ID;
  status: Reservation["status"];
  previousStatus: Reservation["previousStatus"];
  locks: ReservationTable[];
  tableIds: ID[];
  combinationId: ID | null;
}

export interface StoreOptions {
  realNow?: () => number;
  randomToken?: () => string;
}

function defaultToken(): string {
  return globalThis.crypto.randomUUID().replace(/-/g, "");
}

function emptyStore(opts: StoreOptions = {}): Store {
  return {
    schema: STORE_SCHEMA,
    version: 1,
    clock: { offsetMs: 0, isReal: false },
    seq: 1000,
    realNow: opts.realNow ?? (() => Date.now()),
    randomToken: opts.randomToken ?? defaultToken,
    organization: { id: "org_shijiri", name: "", isMock: true },
    locations: [],
    areas: [],
    tables: [],
    combinations: [],
    servicePeriods: [],
    turnTimeRules: [],
    bookingRules: [],
    paymentRules: [],
    guests: [],
    reservations: [],
    reservationTables: [],
    waitlist: [],
    visits: [],
    holds: [],
    outbox: [],
    alerts: [],
    audit: [],
    idempotency: new Map(),
    seatUndo: new Map(),
    appliedKeys: new Set(),
  };
}

/** A fresh, seeded store (tests use this directly; the app uses getStore()). */
export function createStore(opts: StoreOptions = {}): Store {
  const s = emptyStore(opts);
  seedStore(s);
  return s;
}

/** Restore the seed and the default demo clock IN PLACE (same object, version keeps growing). */
export function resetStore(s: Store): void {
  const fresh = emptyStore({ realNow: s.realNow, randomToken: s.randomToken });
  seedStore(fresh);
  const version = s.version + 1;
  Object.assign(s, fresh, { version });
}

type GlobalWithStore = typeof globalThis & { __shijiriStore?: Store };

/** The process-wide singleton. */
export function getStore(): Store {
  const g = globalThis as GlobalWithStore;
  if (!g.__shijiriStore || g.__shijiriStore.schema !== STORE_SCHEMA) {
    g.__shijiriStore = createStore();
  }
  return g.__shijiriStore;
}

// ------------------------------------------------------------------ helpers

export function nowMs(s: Store): number {
  return s.realNow() + s.clock.offsetMs;
}
export function nowIso(s: Store): ISODateTime {
  return new Date(nowMs(s)).toISOString();
}
export function nextId(s: Store, prefix: string): ID {
  s.seq += 1;
  return `${prefix}_${s.seq}`;
}
export function bump(s: Store): void {
  s.version += 1;
}

export function findLocation(s: Store, locationId: ID): Location {
  const loc = s.locations.find((l) => l.id === locationId);
  if (!loc) throw notFound("Location");
  return loc;
}

export function getConfig(s: Store, locationId: ID): LocationConfig {
  const location = findLocation(s, locationId);
  const bookingRules = s.bookingRules.find((b) => b.locationId === locationId);
  if (!bookingRules) throw notFound("Location settings");
  const here = <T extends { locationId: ID }>(rows: T[]) => rows.filter((r) => r.locationId === locationId);
  return {
    location,
    areas: here(s.areas).sort((a, b) => a.sortOrder - b.sortOrder),
    tables: here(s.tables),
    combinations: here(s.combinations),
    servicePeriods: here(s.servicePeriods),
    turnTimeRules: here(s.turnTimeRules).sort((a, b) => a.minParty - b.minParty),
    bookingRules,
    paymentRules: here(s.paymentRules).sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

/** The operational rows of one location, for the pure engine. */
export function engineState(s: Store, locationId: ID): EngineState {
  const here = <T extends { locationId: ID }>(rows: T[]) => rows.filter((r) => r.locationId === locationId);
  return {
    reservations: here(s.reservations),
    reservationTables: here(s.reservationTables),
    visits: here(s.visits),
    holds: here(s.holds),
    waitlist: here(s.waitlist),
  };
}
