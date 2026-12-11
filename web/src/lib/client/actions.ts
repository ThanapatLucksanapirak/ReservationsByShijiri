"use client";

/**
 * Every mutation the UI can make. Each action returns the typed result,
 * throws ApiError (see api.ts) and triggers an immediate refresh of all data
 * on screen (also after a failure: a 409 usually means the screen is stale).
 */
import type {
  Alert,
  CancellationOutcome,
  ConfigUpdateBody,
  DemoClock,
  Guest,
  GuestPatch,
  HoldCreateBody,
  ID,
  ISODateTime,
  Location,
  LocationConfig,
  LocationCreateBody,
  LocationPatch,
  OpsApplyResult,
  PublicCreateReservationBody,
  PublicModifyReservationBody,
  PublicReservation,
  PublicWaitlistStatus,
  Reservation,
  ReservationActionBody,
  ReservationPatch,
  RuleEffect,
  StaffCreateReservationBody,
  TableHold,
  Visit,
  VisitActionBody,
  WaitlistActionBody,
  WaitlistAddBody,
  WaitlistEntry,
  WaitlistLeftReason,
  WaitlistPatch,
  WalkInBody,
} from "@/lib/domain/types";
import { apiSend } from "./api";
import { setServerClock } from "./clock";
import { getStaffRole } from "./location";
import { invalidateAll } from "./resource";

async function mutate<T>(method: "POST" | "PATCH" | "PUT", path: string, body?: unknown): Promise<T> {
  try {
    return await apiSend<T>(method, path, body);
  } finally {
    void invalidateAll();
  }
}

/** Staff bodies carry the placeholder role for the audit log. */
const staff = <T extends object>(body: T): T & { role: string } => ({ ...body, role: getStaffRole() });

const enc = encodeURIComponent;

interface ReservationResult {
  reservation: Reservation;
  visit?: Visit;
  outcome?: CancellationOutcome;
}

async function reservationPatch(id: ID, body: ReservationActionBody): Promise<ReservationResult> {
  return mutate<ReservationResult>("PATCH", `/api/reservations/${enc(id)}`, staff(body));
}
async function visitPatch(id: ID, body: VisitActionBody): Promise<Visit> {
  return (await mutate<{ visit: Visit }>("PATCH", `/api/visits/${enc(id)}`, staff(body))).visit;
}
async function waitlistPatch(id: ID, body: WaitlistActionBody): Promise<{ entry: WaitlistEntry; visit?: Visit }> {
  return mutate<{ entry: WaitlistEntry; visit?: Visit }>("PATCH", `/api/waitlist/${enc(id)}`, staff(body));
}
async function clockPost(body: { setTo?: ISODateTime; advanceMin?: number; useRealTime?: true }): Promise<DemoClock> {
  const res = await mutate<{ clock: DemoClock }>("POST", "/api/demo/clock", body);
  setServerClock(res.clock);
  return res.clock;
}

/** A fresh idempotency key. Create ONE per booking attempt (per form), reuse it for retries / double taps. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** Guest (public) booking flow. */
export const bookingActions = {
  /** 409 SLOT_TAKEN -> err.details: SlotTakenDetails { reason, alternatives, otherDates }. */
  async create(body: PublicCreateReservationBody): Promise<PublicReservation> {
    return (await mutate<{ reservation: PublicReservation }>("POST", "/api/public/reservations", body)).reservation;
  },
  async modify(token: string, patch: PublicModifyReservationBody): Promise<PublicReservation> {
    return (await mutate<{ reservation: PublicReservation }>("PATCH", `/api/public/reservations/${enc(token)}`, patch))
      .reservation;
  },
  async cancel(token: string): Promise<{ reservation: PublicReservation; outcome: CancellationOutcome }> {
    return mutate("POST", `/api/public/reservations/${enc(token)}/cancel`, {});
  },
};

/** Staff actions on reservations. */
export const reservationActions = {
  /** Staff / phone booking. Bypasses cutoff, online max and online-bookable; never double-books. */
  async create(body: StaffCreateReservationBody): Promise<Reservation> {
    return (await mutate<{ reservation: Reservation }>("POST", "/api/reservations", staff(body))).reservation;
  },
  async confirm(id: ID): Promise<Reservation> {
    return (await reservationPatch(id, { action: "confirm" })).reservation;
  },
  async arrive(id: ID): Promise<Reservation> {
    return (await reservationPatch(id, { action: "arrive" })).reservation;
  },
  /**
   * Seat now. tableIds default to the assigned tables.
   * 409 TABLE_UNAVAILABLE -> err.details: TableUnavailableDetails; when
   * details.canAllowShort, retry with { allowShort: true } after the host confirms.
   */
  async seat(id: ID, opts: { tableIds?: ID[]; allowShort?: boolean } = {}): Promise<{ reservation: Reservation; visit: Visit }> {
    const res = await reservationPatch(id, { action: "seat", ...opts });
    return { reservation: res.reservation, visit: res.visit as Visit };
  },
  /** Re-assign tables (before seating) or move a seated party. */
  async move(id: ID, tableIds: ID[], opts: { allowShort?: boolean } = {}): Promise<Reservation> {
    return (await reservationPatch(id, { action: "move", tableIds, ...opts })).reservation;
  },
  async finish(id: ID): Promise<Reservation> {
    return (await reservationPatch(id, { action: "finish" })).reservation;
  },
  /** chargeFee: true charges the mock no-show fee / keeps the deposit; otherwise it is released / refunded. */
  async noShow(id: ID, opts: { chargeFee?: boolean } = {}): Promise<{ reservation: Reservation; outcome: CancellationOutcome }> {
    const res = await reservationPatch(id, { action: "no_show", chargeFee: opts.chargeFee === true });
    return { reservation: res.reservation, outcome: res.outcome as CancellationOutcome };
  },
  async cancel(id: ID, opts: { chargeFee?: boolean } = {}): Promise<{ reservation: Reservation; outcome: CancellationOutcome }> {
    const res = await reservationPatch(id, { action: "cancel", chargeFee: opts.chargeFee === true });
    return { reservation: res.reservation, outcome: res.outcome as CancellationOutcome };
  },
  /**
   * cancelled / no_show -> booked (if a table is still free), arrived -> not arrived,
   * seated -> arrived (only while the visit is open: ends it and frees its tables).
   */
  async undo(id: ID): Promise<Reservation> {
    return (await reservationPatch(id, { action: "undo" })).reservation;
  },
  /** Time / party size changes re-assign tables atomically (409 SLOT_TAKEN / TABLE_UNAVAILABLE when impossible). */
  async update(id: ID, patch: ReservationPatch): Promise<Reservation> {
    return (await reservationPatch(id, { action: "update", patch })).reservation;
  },
  /** After a guest's late cancellation (payment.feePending): charge / waive the mock fee. */
  async chargeFee(id: ID): Promise<Reservation> {
    return (await reservationPatch(id, { action: "charge_fee" })).reservation;
  },
  async waiveFee(id: ID): Promise<Reservation> {
    return (await reservationPatch(id, { action: "waive_fee" })).reservation;
  },
  /** S7: record "Kitchen told" in the reservation's history. */
  async kitchenTold(id: ID): Promise<Reservation> {
    return (await reservationPatch(id, { action: "kitchen_told" })).reservation;
  },
};

export const walkInActions = {
  /** Seat a party with no reservation. 409 TABLE_UNAVAILABLE like reservation.seat. */
  async seat(body: WalkInBody): Promise<Visit> {
    return (await mutate<{ visit: Visit }>("POST", "/api/walkins", staff(body))).visit;
  },
};

export const visitActions = {
  /** Party left: frees the table(s), finishes the linked reservation. */
  finish: (id: ID): Promise<Visit> => visitPatch(id, { action: "finish" }),
  move: (id: ID, tableIds: ID[], opts: { allowShort?: boolean } = {}): Promise<Visit> =>
    visitPatch(id, { action: "move", tableIds, ...opts }),
  /** Push the expected end back by N minutes (from now when already over time). */
  extend: (id: ID, minutes: number): Promise<Visit> => visitPatch(id, { action: "extend", minutes }),
  /** Undo a walk-in seat (the visit is removed). */
  unseat: (id: ID): Promise<Visit> => visitPatch(id, { action: "unseat" }),
  /** Undo "Clear table" within 15 minutes. */
  reopen: (id: ID): Promise<Visit> => visitPatch(id, { action: "reopen" }),
};

export const waitlistActions = {
  /** Adds the party with a server-computed quote and queues a mock SMS with the /w/<token> link. */
  async add(body: WaitlistAddBody): Promise<WaitlistEntry> {
    return (await mutate<{ entry: WaitlistEntry }>("POST", "/api/waitlist", staff(body))).entry;
  },
  /** Mock SMS "your table is ready". */
  async notify(id: ID): Promise<WaitlistEntry> {
    return (await waitlistPatch(id, { action: "notify" })).entry;
  },
  async seat(id: ID, tableIds: ID[], opts: { allowShort?: boolean } = {}): Promise<{ entry: WaitlistEntry; visit: Visit }> {
    const res = await waitlistPatch(id, { action: "seat", tableIds, ...opts });
    return { entry: res.entry, visit: res.visit as Visit };
  },
  async leave(id: ID, reason: WaitlistLeftReason = "removed"): Promise<WaitlistEntry> {
    return (await waitlistPatch(id, { action: "leave", reason })).entry;
  },
  async requeue(id: ID): Promise<WaitlistEntry> {
    return (await waitlistPatch(id, { action: "requeue" })).entry;
  },
  async update(id: ID, patch: WaitlistPatch): Promise<WaitlistEntry> {
    return (await waitlistPatch(id, { action: "update", patch })).entry;
  },
  /** PUBLIC: the guest leaves the list from /w/[token]. */
  async leaveByToken(token: string): Promise<PublicWaitlistStatus> {
    return (await mutate<{ waitlist: PublicWaitlistStatus }>("POST", `/api/public/waitlist/${enc(token)}/leave`, {})).waitlist;
  },
};

export const guestActions = {
  async update(id: ID, patch: GuestPatch): Promise<Guest> {
    return (await mutate<{ guest: Guest }>("PATCH", `/api/guests/${enc(id)}`, staff(patch))).guest;
  },
};

export const holdActions = {
  /** 409 CONFLICT when the table is booked / occupied / held in that window. */
  async create(body: HoldCreateBody): Promise<TableHold> {
    return (await mutate<{ hold: TableHold }>("POST", "/api/holds", staff(body))).hold;
  },
  async release(id: ID): Promise<TableHold> {
    return (await mutate<{ hold: TableHold }>("PATCH", `/api/holds/${enc(id)}`, staff({ action: "release" as const }))).hold;
  },
};

export const alertActions = {
  async dismiss(id: ID): Promise<Alert> {
    return (await mutate<{ alert: Alert }>("PATCH", `/api/alerts/${enc(id)}`, staff({ action: "dismiss" as const }))).alert;
  },
  async resolve(id: ID): Promise<Alert> {
    return (await mutate<{ alert: Alert }>("PATCH", `/api/alerts/${enc(id)}`, staff({ action: "resolve" as const }))).alert;
  },
};

export const adminActions = {
  /** New MOCK location with the default layout, hours and rules. */
  async createLocation(body: LocationCreateBody): Promise<Location> {
    return (await mutate<{ location: Location }>("POST", "/api/locations", staff(body))).location;
  },
  async updateLocation(id: ID, patch: LocationPatch): Promise<Location> {
    return (await mutate<{ location: Location }>("PATCH", `/api/locations/${enc(id)}`, staff(patch))).location;
  },
  /**
   * Replace whole sections of a location's settings. Only send the sections
   * that changed. 400 VALIDATION -> err.fields (keys like "tables[2].maxSeats");
   * 409 CONFLICT -> err.details.blocked (tables/combinations with bookings).
   */
  async saveConfig(locationId: ID, body: ConfigUpdateBody): Promise<LocationConfig> {
    return (await mutate<{ config: LocationConfig }>("PUT", `/api/locations/${enc(locationId)}/config`, staff(body))).config;
  },
};

export const demoActions = {
  /** Restore the seed and the default demo clock (today 5:40 PM at the location). */
  async reset(): Promise<{ version: number; clock: DemoClock }> {
    const res = await mutate<{ version: number; clock: DemoClock }>("POST", "/api/demo/reset", {});
    setServerClock(res.clock);
    return res;
  },
  setClock: (iso: ISODateTime): Promise<DemoClock> => clockPost({ setTo: iso }),
  advance: (minutes: number): Promise<DemoClock> => clockPost({ advanceMin: minutes }),
  /** Not a React hook despite the name (BOSS_PLAN naming). */
  useRealTime: (): Promise<DemoClock> => clockPost({ useRealTime: true }),
};

export const opsActions = {
  /** Apply rule-engine effects. Idempotent by alert / message key. */
  apply: (locationId: ID, effects: RuleEffect[]): Promise<OpsApplyResult> =>
    mutate<OpsApplyResult>("POST", "/api/ops/apply", { locationId, effects }),
};

export const actions = {
  booking: bookingActions,
  reservation: reservationActions,
  walkIn: walkInActions,
  visit: visitActions,
  waitlist: waitlistActions,
  guest: guestActions,
  hold: holdActions,
  alert: alertActions,
  admin: adminActions,
  demo: demoActions,
  ops: opsActions,
};
