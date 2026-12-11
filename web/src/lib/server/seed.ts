/**
 * Deterministic seed: ONE mock location, "Shijiri Demo" (BOSS_PLAN section 4).
 * Everything is generated relative to the default demo clock: today's date in
 * the location zone at 17:40, so dinner service is live.
 */
import { buildBusy, isFree } from "@/lib/domain/busy";
import { emptyPayment, initialPayment, matchPaymentRule, policyText } from "@/lib/domain/payment";
import { turnMinutes } from "@/lib/domain/scoring";
import { MINUTE_MS, addDays, addMinutes, formatDateTime, formatTime, localDateOf, ms, zonedToUtc } from "@/lib/domain/time";
import type {
  Area,
  BookingRules,
  Guest,
  ID,
  ISODateTime,
  LocalTime,
  Location,
  LocationConfig,
  Occasion,
  PaymentRule,
  Reservation,
  ReservationSource,
  ReservationStatus,
  ServicePeriod,
  Table,
  TableCombination,
  TurnTimeRule,
  Weekday,
} from "@/lib/domain/types";
import { reservationMessages, waitlistMessage } from "./messages";
import { engineState, getConfig, type Store } from "./store";

export const SEED = {
  organizationId: "org_shijiri",
  locationId: "loc_demo",
  timeZone: "America/New_York",
  /** Default demo clock: today at this local time. */
  clockTime: "17:40",
  areas: { dining: "area_dining", patio: "area_patio" },
  tables: {
    T1: "tbl_t1", T2: "tbl_t2", T3: "tbl_t3", T4: "tbl_t4", T5: "tbl_t5",
    T6: "tbl_t6", T7: "tbl_t7", T8: "tbl_t8", P1: "tbl_p1", P2: "tbl_p2",
  },
  combinations: {
    T1T2: "combo_t1_t2", P1P2: "combo_p1_p2", T5T6: "combo_t5_t6",
    T6T7: "combo_t6_t7", T7T8: "combo_t7_t8", T5T6T7: "combo_t5_t6_t7",
  },
  servicePeriods: { dinner: "sp_dinner", weekendLunch: "sp_weekend_lunch" },
  paymentRules: { deposit: "pay_deposit", cardHold: "pay_card_hold" },
  holdId: "hold_1",
} as const;

const ALL_DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** Small deterministic PRNG (mulberry32). */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeCode(rand: () => number): string {
  let out = "SHJ-";
  for (let i = 0; i < 4; i++) out += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return out;
}

/**
 * The default layout and rules. Used for the seed location (stable ids such as
 * tbl_t1) and, with a suffix, for locations added in Admin (tbl_<suffix>_t1).
 */
export function buildDefaultConfig(location: Location, idSuffix = ""): Omit<LocationConfig, "location"> {
  const locationId = location.id;
  const id = (prefix: string, slug: string) => (idSuffix ? `${prefix}_${idSuffix}_${slug}` : `${prefix}_${slug}`);
  const dining = id("area", "dining");
  const patio = id("area", "patio");
  const areas: Area[] = [
    { id: dining, locationId, name: "Dining Room", sortOrder: 1 },
    { id: patio, locationId, name: "Patio", sortOrder: 2 },
  ];
  const t = (
    name: string, areaId: ID, minSeats: number, maxSeats: number, priority: number,
    shape: Table["shape"], x: number, y: number, w: number, h: number,
  ): Table => ({
    id: id("tbl", name.toLowerCase()), locationId, areaId, name, minSeats, maxSeats,
    combinable: true, onlineBookable: true, active: true, priority, shape, x, y, w, h,
  });
  const tables: Table[] = [
    t("T1", dining, 1, 2, 1, "square", 6, 6, 9, 9),
    t("T2", dining, 1, 2, 2, "square", 17, 6, 9, 9),
    t("T3", dining, 1, 2, 3, "square", 34, 6, 9, 9),
    t("T4", dining, 1, 2, 4, "square", 50, 6, 9, 9),
    t("T5", dining, 2, 4, 5, "rect", 6, 24, 14, 9),
    t("T6", dining, 2, 4, 6, "rect", 22, 24, 14, 9),
    t("T7", dining, 2, 4, 7, "rect", 38, 24, 14, 9),
    t("T8", dining, 4, 6, 10, "rect", 38, 42, 20, 11),
    t("P1", patio, 1, 2, 8, "round", 74, 8, 9, 9),
    t("P2", patio, 1, 2, 9, "round", 86, 8, 9, 9),
  ];
  const c = (names: string[], minSeats: number, maxSeats: number, priority: number, onlineBookable = true): TableCombination => ({
    id: id("combo", names.map((n) => n.toLowerCase()).join("_")),
    locationId,
    name: names.join(" + "),
    tableIds: names.map((n) => id("tbl", n.toLowerCase())),
    minSeats, maxSeats, onlineBookable, priority, active: true,
  });
  const combinations: TableCombination[] = [
    c(["T1", "T2"], 3, 4, 1),
    c(["P1", "P2"], 3, 4, 2),
    c(["T5", "T6"], 5, 8, 3),
    c(["T6", "T7"], 5, 8, 4),
    c(["T7", "T8"], 7, 10, 5),
    c(["T5", "T6", "T7"], 9, 12, 6, false),
  ];
  const servicePeriods: ServicePeriod[] = [
    {
      id: id("sp", "dinner"), locationId, name: "Dinner", weekdays: [...ALL_DAYS],
      opensAt: "17:00", closesAt: "23:00", firstSeating: "17:00", lastSeating: "21:00",
      slotIntervalMin: 15, maxCoversPerSlot: 10, maxPartiesPerSlot: 4, active: true,
    },
    {
      id: id("sp", "weekend_lunch"), locationId, name: "Weekend Lunch", weekdays: [6, 0],
      opensAt: "11:30", closesAt: "15:30", firstSeating: "11:30", lastSeating: "13:30",
      slotIntervalMin: 15, maxCoversPerSlot: 10, maxPartiesPerSlot: null, active: true,
    },
  ];
  const turn = (slug: string, minParty: number, maxParty: number, minutes: number): TurnTimeRule => ({
    id: id("turn", slug), locationId, minParty, maxParty, minutes,
  });
  const turnTimeRules: TurnTimeRule[] = [
    turn("1_2", 1, 2, 120), turn("3_4", 3, 4, 150), turn("5_6", 5, 6, 180), turn("7_plus", 7, 40, 240),
  ];
  const bookingRules: BookingRules = {
    locationId, bookingWindowDays: 60, minPartySize: 1, maxOnlinePartySize: 8, sameDayCutoffMin: 60,
    bufferMin: 0, holdReleaseMin: 120, lateAlertMin: 10, noShowGraceMin: 20, overTurnAlertMin: 10,
    conflictLookaheadMin: 30, waitlistNotifyGraceMin: 10, arrivedWaitAlertMin: 10, nearFitMin: 15,
  };
  const paymentRules: PaymentRule[] = [
    {
      id: id("pay", "deposit"), locationId, name: "Deposit for large parties", kind: "deposit",
      minParty: 6, maxParty: null, weekdays: null, amountPerGuestCents: 2000, cancelWindowHours: 48,
      policyVersion: "deposit-v1", active: true, sortOrder: 1,
    },
    {
      id: id("pay", "card_hold"), locationId, name: "Card hold", kind: "card_hold",
      minParty: 1, maxParty: 5, weekdays: null, amountPerGuestCents: 2500, cancelWindowHours: 24,
      policyVersion: "hold-v1", active: true, sortOrder: 2,
    },
  ];
  return { areas, tables, combinations, servicePeriods, turnTimeRules, bookingRules, paymentRules };
}

export function installConfig(s: Store, cfg: Omit<LocationConfig, "location">): void {
  s.areas.push(...cfg.areas);
  s.tables.push(...cfg.tables);
  s.combinations.push(...cfg.combinations);
  s.servicePeriods.push(...cfg.servicePeriods);
  s.turnTimeRules.push(...cfg.turnTimeRules);
  s.bookingRules.push(cfg.bookingRules);
  s.paymentRules.push(...cfg.paymentRules);
}

/** The instant the demo clock starts at: today (location zone) 17:40. */
export function defaultDemoNow(realNowMs: number, timeZone: string = SEED.timeZone): ISODateTime {
  return zonedToUtc(localDateOf(realNowMs, timeZone), SEED.clockTime, timeZone);
}

export function seedStore(s: Store): void {
  const rand = prng(20261211);
  const tz = SEED.timeZone;
  const real = s.realNow();
  const seedNow = defaultDemoNow(real, tz);
  const today = localDateOf(seedNow, tz);
  s.clock = { offsetMs: ms(seedNow) - real, isReal: false };
  s.seq = 1000;

  s.organization = { id: SEED.organizationId, name: "Shijiri Restaurant Group (Mock)", isMock: true };
  const location: Location = {
    id: SEED.locationId,
    organizationId: SEED.organizationId,
    name: "Shijiri Demo",
    isMock: true,
    active: true,
    address: "123 Example Street, Demo City (mock address)",
    phone: "(555) 010-0199",
    timeZone: tz,
    currency: "USD",
    squareLocationId: "MOCK-SQ-LOC-1",
    blurb: "A mock location for the demo. Nothing here is real: no real bookings, payments or messages.",
  };
  s.locations.push(location);
  installConfig(s, buildDefaultConfig(location));
  const cfg = getConfig(s, location.id);
  const T = SEED.tables;

  // ------------------------------------------------------------- guests
  const at = (time: LocalTime, dayOffset = 0): ISODateTime => zonedToUtc(addDays(today, dayOffset), time, tz);
  const guest = (
    n: number, firstName: string, lastName: string, tags: string[], visitCount: number,
    noShowCount = 0, notes = "", smsConsent = true,
  ): Guest => ({
    id: `gst_${n}`, firstName, lastName,
    phone: `+15550100${String(100 + n).padStart(3, "0")}`,
    email: `${firstName}.${lastName}@example.com`.toLowerCase(),
    tags, notes, smsConsent, smsConsentAt: smsConsent ? addMinutes(seedNow, -60 * 24 * (20 + n)) : null,
    noShowCount, visitCount, createdAt: addMinutes(seedNow, -60 * 24 * (30 + n)),
  });
  s.guests.push(
    guest(1, "Ava", "Martin", ["VIP"], 14, 0, "Prefers a quiet table. Friend of the owner."),
    guest(2, "Noah", "Kim", ["Regular"], 8),
    guest(3, "Mia", "Lopez", ["Allergy: shellfish"], 3, 0, "Severe shellfish allergy: tell the kitchen."),
    guest(4, "Liam", "Chen", [], 1, 2, "Two no-shows on record."),
    guest(5, "Emma", "Rossi", [], 2),
    guest(6, "Lucas", "Brown", ["Regular"], 6),
    guest(7, "Sofia", "Nguyen", [], 1),
    guest(8, "Ethan", "Patel", [], 2, 0, "Usually books for the whole team."),
    guest(9, "Olivia", "Sato", [], 0, 0, "", false),
    guest(10, "Mason", "Clark", [], 1),
    guest(11, "Isabella", "Reyes", ["Regular"], 5),
    guest(12, "James", "Walker", [], 0),
  );
  const guestById = (id: ID) => s.guests.find((g) => g.id === id) as Guest;

  // -------------------------------------------------------- reservations
  let resN = 0;
  const audit = (at_: ISODateTime, action: string, entityType: string, entityId: ID, summary: string) => {
    s.audit.push({
      id: `aud_${s.audit.length + 1}`, locationId: location.id, at: at_, actor: "system", role: null,
      action, entityType, entityId, summary,
    });
  };
  const outboxAt = (createdAt: ISODateTime, drafts: ReturnType<typeof reservationMessages>) => {
    for (const d of drafts) s.outbox.push({ ...d, id: `msg_${s.outbox.length + 1}`, createdAt });
  };

  interface SeedRes {
    time: LocalTime; day?: number; party: number; guestId: ID; tables: ID[];
    status?: ReservationStatus; source?: ReservationSource; occasion?: Occasion;
    dietary?: string; notes?: string; staffNotes?: string; createdDaysAgo?: number;
  }
  /** Adds a reservation and its locks, asserting the no-overlap invariant. */
  const addRes = (r: SeedRes): Reservation => {
    resN += 1;
    const id = `res_${resN}`;
    const g = guestById(r.guestId);
    const startsAt = at(r.time, r.day ?? 0);
    const date = localDateOf(startsAt, tz);
    const durationMin = turnMinutes(cfg.turnTimeRules, r.party);
    const endsAt = addMinutes(startsAt, durationMin);
    const status = r.status ?? "booked";
    const source = r.source ?? "online";
    const rule = source === "online" ? matchPaymentRule(cfg.paymentRules, r.party, date) : null;
    const createdAt = addMinutes(seedNow, -60 * 24 * (r.createdDaysAgo ?? 3) - resN * 7);
    const combinationId =
      cfg.combinations.find((c) => c.tableIds.length === r.tables.length && c.tableIds.every((t) => r.tables.includes(t)))?.id ?? null;
    const res: Reservation = {
      id, locationId: location.id, guestId: g.id, code: makeCode(rand),
      manageToken: `demo${String(resN).padStart(2, "0")}${Math.floor(rand() * 0xffffffff).toString(16).padStart(8, "0")}`,
      date, startsAt, endsAt, durationMin, partySize: r.party, tableIds: [...r.tables], combinationId,
      status, previousStatus: null, source,
      occasion: r.occasion ?? "none", dietary: r.dietary ?? "", notes: r.notes ?? "", staffNotes: r.staffNotes ?? "",
      smsConsent: g.smsConsent,
      policyConsent: rule
        ? { policyVersion: rule.policyVersion, text: policyText(rule, location) as string, agreedAt: createdAt, ip: null }
        : null,
      payment: rule ? initialPayment(rule, r.party, `MOCK-SQ-${id.toUpperCase()}`) : emptyPayment(),
      idempotencyKey: null, createdAt, updatedAt: createdAt,
      arrivedAt: null, seatedAt: null, finishedAt: null, cancelledAt: null, cancelledBy: null,
    };
    const holdsLock = status === "booked" || status === "confirmed" || status === "arrived";
    if (holdsLock) {
      const busy = buildBusy(cfg, engineState(s, location.id), seedNow);
      if (!isFree(busy, r.tables, ms(startsAt), ms(endsAt))) {
        throw new Error(`Seed invariant broken: ${id} overlaps an existing lock on ${r.tables.join(", ")}`);
      }
      for (const tableId of r.tables) {
        s.reservationTables.push({
          id: `lock_${s.reservationTables.length + 1}`, locationId: location.id, reservationId: id,
          tableId, combinationId, startsAt, endsAt,
        });
      }
    }
    s.reservations.push(res);
    outboxAt(createdAt, reservationMessages("booking_confirmation", location, res, g));
    audit(createdAt, "reservation.create", "reservation", id, `${source === "online" ? "Online" : source === "phone" ? "Phone" : source === "walk_in" ? "Walk-in" : "Staff"} booking ${res.code}: ${g.firstName} ${g.lastName}, party of ${r.party}, ${formatDateTime(startsAt, tz)}`);
    return res;
  };

  /** Seats a seeded reservation in the past: creates the Visit and re-points the lock. */
  const seat = (res: Reservation, seatedTime: LocalTime, visitId: ID) => {
    const seatedAt = at(seatedTime);
    const expectedEndAt = addMinutes(seatedAt, res.durationMin);
    s.reservationTables = s.reservationTables.filter((l) => l.reservationId !== res.id);
    const busy = buildBusy(cfg, engineState(s, location.id), seedNow);
    if (!isFree(busy, res.tableIds, ms(seatedAt), ms(expectedEndAt))) {
      throw new Error(`Seed invariant broken: seating ${res.id} overlaps`);
    }
    for (const tableId of res.tableIds) {
      s.reservationTables.push({
        id: `lock_${res.id}_${tableId}`, locationId: location.id, reservationId: res.id, tableId,
        combinationId: res.combinationId, startsAt: seatedAt, endsAt: expectedEndAt,
      });
    }
    res.previousStatus = "confirmed";
    res.status = "seated";
    res.arrivedAt = addMinutes(seatedAt, -3);
    res.seatedAt = seatedAt;
    res.updatedAt = seatedAt;
    s.visits.push({
      id: visitId, locationId: location.id, tableIds: [...res.tableIds], guestId: res.guestId,
      reservationId: res.id, waitlistEntryId: null, source: "reservation",
      name: `${guestById(res.guestId).firstName} ${guestById(res.guestId).lastName}`,
      partySize: res.partySize, status: "seated", seatedAt, expectedEndAt, finishedAt: null,
    });
    audit(seatedAt, "reservation.seat", "reservation", res.id, `Seated at ${formatTime(seatedAt, tz)}`);
  };

  // Today. Seated parties first (their locks start in the past).
  const r1 = addRes({ time: "17:00", party: 2, guestId: "gst_2", tables: [T.T2], status: "confirmed" });
  seat(r1, "17:05", "vis_1");
  const r2 = addRes({ time: "17:15", party: 4, guestId: "gst_5", tables: [T.T5], status: "confirmed" });
  seat(r2, "17:20", "vis_2");
  // Walk-in on the patio since 15:35: turn 120 min, so it runs over at 17:35.
  s.visits.push({
    id: "vis_3", locationId: location.id, tableIds: [T.P1], guestId: null, reservationId: null,
    waitlistEntryId: null, source: "walk_in", name: "Walk-in", partySize: 2, status: "seated",
    seatedAt: at("15:35"), expectedEndAt: at("17:35"), finishedAt: null,
  });
  audit(at("15:35"), "walkin.seat", "visit", "vis_3", "Seated walk-in, party of 2, at P1");

  const r3 = addRes({ time: "17:45", party: 2, guestId: "gst_7", tables: [T.T3], status: "arrived" });
  r3.previousStatus = "confirmed";
  r3.arrivedAt = at("17:38");
  r3.updatedAt = at("17:38");
  addRes({ time: "17:30", party: 2, guestId: "gst_10", tables: [T.T4], status: "confirmed" }); // late: not arrived
  addRes({ time: "18:00", party: 2, guestId: "gst_6", tables: [T.T1] });
  addRes({
    time: "18:30", party: 4, guestId: "gst_3", tables: [T.T7], status: "confirmed",
    dietary: "Shellfish allergy", notes: "One guest has a shellfish allergy.",
  });
  addRes({
    time: "19:00", party: 6, guestId: "gst_8", tables: [T.T8], status: "confirmed", occasion: "birthday",
    notes: "Birthday dinner. A candle on the dessert, please.",
  });
  addRes({
    time: "19:30", party: 2, guestId: "gst_1", tables: [T.T2], status: "confirmed", occasion: "anniversary",
    staffNotes: "VIP: greet by name.",
  });
  addRes({ time: "20:00", party: 5, guestId: "gst_11", tables: [T.T5, T.T6], source: "phone" });
  addRes({ time: "20:30", party: 2, guestId: "gst_12", tables: [T.T3] });

  const cancelled = addRes({ time: "18:15", party: 2, guestId: "gst_9", tables: [T.T4], status: "cancelled", createdDaysAgo: 5 });
  cancelled.previousStatus = "booked";
  cancelled.cancelledAt = addMinutes(seedNow, -60 * 30);
  cancelled.cancelledBy = "guest";
  cancelled.updatedAt = cancelled.cancelledAt;
  cancelled.payment = { ...cancelled.payment, status: "released" };
  outboxAt(cancelled.cancelledAt, reservationMessages("booking_cancelled", location, cancelled, guestById("gst_9")));
  audit(cancelled.cancelledAt, "reservation.cancel", "reservation", cancelled.id, "Cancelled by the guest (free, outside 24 h)");

  const noShow = addRes({ time: "17:00", party: 2, guestId: "gst_4", tables: [T.T6], status: "no_show" });
  noShow.previousStatus = "confirmed";
  noShow.updatedAt = at("17:25");
  noShow.payment = { ...noShow.payment, status: "fee_charged" };
  audit(at("17:25"), "reservation.no_show", "reservation", noShow.id, "Marked no-show after 20 min; fee charged");

  // Tomorrow: the 19:00 slot is full (4 parties / 10 covers = pacing cap) to show alternatives.
  addRes({ time: "18:00", day: 1, party: 4, guestId: "gst_1", tables: [T.T6], status: "confirmed" });
  addRes({ time: "19:00", day: 1, party: 2, guestId: "gst_2", tables: [T.T1] });
  addRes({ time: "19:00", day: 1, party: 2, guestId: "gst_6", tables: [T.T2] });
  addRes({ time: "19:00", day: 1, party: 2, guestId: "gst_9", tables: [T.T3] });
  addRes({ time: "19:00", day: 1, party: 4, guestId: "gst_5", tables: [T.T5] });
  // Day after tomorrow.
  addRes({ time: "18:30", day: 2, party: 2, guestId: "gst_7", tables: [T.T1] });
  addRes({ time: "19:30", day: 2, party: 6, guestId: "gst_8", tables: [T.T8], occasion: "business" });
  addRes({ time: "20:00", day: 2, party: 3, guestId: "gst_12", tables: [T.T5] });

  // ---------------------------------------------------------------- hold
  s.holds.push({
    id: SEED.holdId, locationId: location.id, tableId: T.P2, reason: "Held for owner's guests",
    startsAt: at("20:00"), endsAt: at("23:00"), releasedAt: null, releasedBy: null,
  });
  audit(addMinutes(seedNow, -300), "hold.create", "hold", SEED.holdId, "Held P2 8:00 PM - 11:00 PM for owner's guests");

  // ------------------------------------------------------------ waitlist
  const wl = (
    n: number, name: string, partySize: number, joined: LocalTime, low: number, high: number,
    status: "waiting" | "notified", notified: LocalTime | null, notes = "",
  ) => {
    const entry = {
      id: `wl_${n}`, locationId: location.id, guestId: null, token: `demowait${n}${Math.floor(rand() * 0xffffffff).toString(16).padStart(8, "0")}`,
      name, phone: `+15550100${160 + n}`, partySize, notes, smsConsent: true, status,
      leftReason: null, quotedMinLow: low, quotedMinHigh: high, quotedAt: at(joined), joinedAt: at(joined),
      notifiedAt: notified ? at(notified) : null, seatedAt: null, leftAt: null, visitId: null,
    };
    s.waitlist.push(entry);
    for (const d of waitlistMessage("waitlist_joined", location, entry)) {
      s.outbox.push({ ...d, id: `msg_${s.outbox.length + 1}`, createdAt: entry.joinedAt });
    }
    if (notified) {
      for (const d of waitlistMessage("waitlist_table_ready", location, entry, cfg.bookingRules.waitlistNotifyGraceMin)) {
        s.outbox.push({ ...d, id: `msg_${s.outbox.length + 1}`, createdAt: at(notified) });
      }
    }
    audit(entry.joinedAt, "waitlist.add", "waitlist", entry.id, `Added ${name}, party of ${partySize}, to the waitlist (quoted ${low}-${high} min)`);
  };
  wl(1, "Quinn", 2, "17:10", 15, 30, "notified", "17:37");
  wl(2, "Harper", 2, "17:28", 20, 30, "waiting", null, "Would like the patio if possible.");
  wl(3, "Diaz family", 4, "17:33", 45, 60, "waiting", null, "High chair needed.");

  s.outbox.sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
  s.audit.sort((a, b) => ms(a.at) - ms(b.at));
  s.audit.push({
    id: `aud_${s.audit.length + 1}`, locationId: null, at: seedNow, actor: "system", role: null,
    action: "demo.seed", entityType: "store", entityId: null,
    summary: "Demo data loaded. Everything is mock: no real bookings, payments or messages.",
  });
  assertNoOverlappingLocks(s);
  void MINUTE_MS;
}

/** Invariant: no two ReservationTable rows on one table overlap. Throws when broken. */
export function assertNoOverlappingLocks(s: Store): void {
  const byTable = new Map<ID, { start: number; end: number; id: ID }[]>();
  for (const l of s.reservationTables) {
    const list = byTable.get(l.tableId) ?? [];
    list.push({ start: ms(l.startsAt), end: ms(l.endsAt), id: l.reservationId });
    byTable.set(l.tableId, list);
  }
  for (const [tableId, list] of byTable) {
    list.sort((a, b) => a.start - b.start);
    for (let i = 1; i < list.length; i++) {
      if (list[i].start < list[i - 1].end && list[i].id !== list[i - 1].id) {
        throw new Error(`Overlapping locks on ${tableId}: ${list[i - 1].id} and ${list[i].id}`);
      }
    }
  }
}
