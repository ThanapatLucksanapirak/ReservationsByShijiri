import { describe, expect, it } from "vitest";
import type { Area, ServicePeriod, StaffSnapshot, Table, TableCandidate } from "@/lib/domain/types";
import { compactDuration, formatCountdown, matchesSearch, spokenCountdown, spokenDuration, surname } from "./format";
import { comboLink, floorLayout, gridColumns, readingOrder } from "./floorLayout";
import { applyOrder, doneList, missingCard, rowAction, seatedList, stableOrder, upcomingList } from "./railModel";
import { candidatesForTable, findCandidate, seatBarState } from "./seatModel";
import { blockBox, buildTimelineBlocks, hourTicks, timelineRange, timelineWidth, xOf } from "./timelineModel";

// ------------------------------------------------------------------ format
describe("countdown formatting", () => {
  it("formats remaining and over time as h:mm", () => {
    expect(formatCountdown(85)).toBe("1:25 left");
    expect(formatCountdown(5)).toBe("0:05 left");
    expect(formatCountdown(0)).toBe("0:00 left");
    expect(formatCountdown(-8)).toBe("+0:08 over");
    expect(formatCountdown(-75)).toBe("+1:15 over");
  });
  it("speaks durations in words", () => {
    expect(spokenDuration(85)).toBe("1 hour 25 minutes");
    expect(spokenDuration(60)).toBe("1 hour");
    expect(spokenDuration(1)).toBe("1 minute");
    expect(spokenDuration(120)).toBe("2 hours");
    expect(spokenCountdown(85)).toBe("1 hour 25 minutes left");
    expect(spokenCountdown(-8)).toBe("8 minutes over");
    expect(spokenCountdown(0)).toBe("time is up");
  });
  it("compacts durations", () => {
    expect(compactDuration(125)).toBe("2 h 05 m");
    expect(compactDuration(50)).toBe("50 min");
    expect(compactDuration(120)).toBe("2 h");
  });
  it("takes the surname but keeps walk-in names", () => {
    expect(surname("Ava Martin")).toBe("Martin");
    expect(surname("Walk-in · 2")).toBe("Walk-in · 2");
    expect(surname("  ")).toBe("Guest");
  });
  it("matches name, phone digits and code", () => {
    const f = { name: "Ava Martin", phone: "+15550100101", code: "SHJ-4F7K" };
    expect(matchesSearch("mart", f)).toBe(true);
    expect(matchesSearch("0101", f)).toBe(true);
    expect(matchesSearch("(555) 010", f)).toBe(true);
    expect(matchesSearch("shj4f", f)).toBe(true);
    expect(matchesSearch("4F7K", f)).toBe(true);
    expect(matchesSearch("noah", f)).toBe(false);
    expect(matchesSearch("", f)).toBe(true);
  });
});

// ------------------------------------------------------------------ floor layout
const area = (id: string, name: string, sortOrder: number): Area => ({ id, locationId: "loc", name, sortOrder });
const table = (id: string, name: string, areaId: string, x: number, y: number, w = 9, h = 9, extra: Partial<Table> = {}): Table => ({
  id,
  locationId: "loc",
  areaId,
  name,
  minSeats: 1,
  maxSeats: 2,
  combinable: true,
  onlineBookable: true,
  active: true,
  priority: 1,
  shape: "square",
  x,
  y,
  w,
  h,
  ...extra,
});

describe("floor layout", () => {
  const areas = [area("a2", "Patio", 2), area("a1", "Dining Room", 1)];
  const tables = [
    table("t2", "T2", "a1", 17, 6),
    table("t1", "T1", "a1", 6, 6),
    table("t5", "T5", "a1", 6, 24, 14, 9),
    table("p1", "P1", "a2", 74, 8, 9, 9, { shape: "round" }),
    table("off", "T9", "a1", 80, 50, 9, 9, { active: false }),
  ];

  it("uses reading order within an area", () => {
    expect(readingOrder(tables.filter((t) => t.areaId === "a1")).map((t) => t.name)).toEqual(["T1", "T2", "T5", "T9"]);
  });

  it("falls back to a grid when real tables are too small, by area order, hiding inactive tables", () => {
    const l = floorLayout(tables, areas);
    expect(l.mode).toBe("grid");
    expect(l.order).toEqual(["t1", "t2", "t5", "p1"]);
    expect(l.rects.has("off")).toBe(false);
    expect(l.areas.map((a) => a.name)).toEqual(["Dining Room", "Patio"]);
    for (const r of l.rects.values()) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(100.001);
      expect(r.y + r.h).toBeLessThanOrEqual(60.001);
    }
    const p1 = l.rects.get("p1")!;
    expect(p1.w).toBeGreaterThanOrEqual(p1.h); // round tables are a stadium, never narrower than tall
  });

  it("keeps the real plan when tables are big enough", () => {
    const big = tables.map((t) => ({ ...t, w: 14, h: 14 }));
    const l = floorLayout(big, areas);
    expect(l.mode).toBe("plan");
    expect(l.rects.get("t1")).toEqual({ x: 6, y: 6, w: 14, h: 14 });
  });

  it("chooses 3..6 columns", () => {
    expect(gridColumns(2)).toBe(3);
    expect(gridColumns(10)).toBe(4);
    expect(gridColumns(40)).toBe(6);
  });

  it("links side-by-side tables horizontally and stacked ones vertically", () => {
    const h = comboLink({ x: 0, y: 0, w: 10, h: 6 }, { x: 12, y: 0, w: 10, h: 6 })!;
    expect(h.w).toBeGreaterThan(h.h);
    const v = comboLink({ x: 0, y: 0, w: 10, h: 6 }, { x: 0, y: 8, w: 10, h: 6 })!;
    expect(v.h).toBeGreaterThan(v.w);
    expect(comboLink({ x: 0, y: 0, w: 10, h: 6 }, { x: 50, y: 40, w: 10, h: 6 })).toBeNull();
  });
});

// ------------------------------------------------------------------ rail model
const iso = (h: number, m = 0) => `2026-12-10T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000Z`;

function snapshotFixture(): StaffSnapshot {
  const pay = { kind: "none", status: "none", amountCents: 0, cardLabel: null, mockRef: null, amountPerGuestCents: 0, cancelWindowHours: 0, feePending: false } as const;
  const res = (id: string, h: number, m: number, status: string, tableIds: string[], party = 2) => ({
    id,
    locationId: "loc",
    guestId: `g_${id}`,
    code: `SHJ-${id}`,
    manageToken: id,
    date: "2026-12-10",
    startsAt: iso(h, m),
    endsAt: iso(h + 2, m),
    durationMin: 120,
    partySize: party,
    tableIds,
    combinationId: null,
    status,
    previousStatus: null,
    source: "online",
    occasion: "none",
    dietary: "",
    notes: "",
    staffNotes: "",
    smsConsent: false,
    policyConsent: null,
    payment: { ...pay },
    idempotencyKey: null,
    createdAt: iso(1),
    updatedAt: iso(1),
    arrivedAt: null,
    seatedAt: null,
    finishedAt: null,
    cancelledAt: null,
    cancelledBy: null,
  });
  const reservations = [
    res("r1", 23, 0, "booked", ["t1"]),
    res("r2", 22, 30, "confirmed", ["t2"]),
    res("r3", 23, 30, "arrived", ["t3"]),
    res("r4", 22, 0, "cancelled", ["t4"]),
    res("r5", 21, 0, "finished", ["t4"]),
    res("r6", 22, 45, "booked", ["t1"]),
  ];
  const guests = reservations.map((r, i) => ({
    id: r.guestId,
    firstName: "Guest",
    lastName: `Name${i}`,
    phone: `+1555010010${i}`,
    email: null,
    tags: [],
    notes: "",
    smsConsent: false,
    smsConsentAt: null,
    noShowCount: 0,
    visitCount: 0,
    createdAt: iso(1),
  }));
  const visit = (id: string, tableIds: string[], seatedAt: string, expectedEndAt: string) => ({
    id,
    locationId: "loc",
    tableIds,
    guestId: null,
    reservationId: null,
    waitlistEntryId: null,
    source: "walk_in",
    name: "Walk-in",
    partySize: 2,
    status: "seated",
    seatedAt,
    expectedEndAt,
    finishedAt: null,
  });
  const visits = [visit("v1", ["t5"], iso(21), iso(23)), visit("v2", ["t6"], iso(20), iso(22)), visit("v3", ["t1"], iso(21, 30), iso(23, 30))];
  return {
    version: 1,
    clock: { offsetMs: 0, isReal: false, now: iso(22, 10) },
    organization: { id: "org", name: "Org", isMock: true },
    locations: [],
    config: {
      location: { id: "loc", organizationId: "org", name: "Demo", isMock: true, active: true, address: "", phone: "", timeZone: "America/New_York", currency: "USD", squareLocationId: null },
      areas: [area("a1", "Dining", 1)],
      tables: ["t1", "t2", "t3", "t4", "t5", "t6"].map((id, i) => table(id, id.toUpperCase(), "a1", i * 12, 5)),
      combinations: [],
      servicePeriods: [
        { id: "sp", locationId: "loc", name: "Dinner", weekdays: [0, 1, 2, 3, 4, 5, 6], opensAt: "17:00", closesAt: "23:00", firstSeating: "17:00", lastSeating: "21:00", slotIntervalMin: 15, maxCoversPerSlot: null, maxPartiesPerSlot: null, active: true },
      ],
      turnTimeRules: [],
      bookingRules: { locationId: "loc", bookingWindowDays: 30, minPartySize: 1, maxOnlinePartySize: 8, sameDayCutoffMin: 0, bufferMin: 0, holdReleaseMin: 120, lateAlertMin: 10, noShowGraceMin: 20, overTurnAlertMin: 10, conflictLookaheadMin: 60, waitlistNotifyGraceMin: 10, arrivedWaitAlertMin: 10, nearFitMin: 15 },
      paymentRules: [],
    },
    today: "2026-12-10",
    guests,
    tableStates: [
      { tableId: "t5", status: "seated", visitId: "v1", minutesRemaining: 50, nextReservationId: null, nextReservationAt: null, freeUntil: null, holdId: null },
      { tableId: "t6", status: "over_time", visitId: "v2", minutesRemaining: -10, nextReservationId: null, nextReservationAt: null, freeUntil: null, holdId: null },
      { tableId: "t1", status: "seated", visitId: "v3", minutesRemaining: 80, nextReservationId: "r6", nextReservationAt: iso(22, 45), freeUntil: iso(22, 45), holdId: null },
    ],
    alerts: [],
    outbox: [],
    audit: [],
    reservations,
    reservationTables: [],
    visits,
    holds: [],
    waitlist: [],
  } as unknown as StaffSnapshot;
}

describe("rail model", () => {
  const snap = snapshotFixture();
  it("pins arrived first, then by time", () => {
    expect(upcomingList(snap, "2026-12-10").map((r) => r.id)).toEqual(["r3", "r2", "r6", "r1"]);
  });
  it("sorts seated by time remaining (over first)", () => {
    expect(seatedList(snap).map((s) => s.visit.id)).toEqual(["v2", "v1", "v3"]);
  });
  it("lists done latest first", () => {
    expect(doneList(snap, "2026-12-10").map((r) => r.id)).toEqual(["r4", "r5"]);
  });
  it("keeps order stable while interacting", () => {
    expect(stableOrder(["a", "b", "c"], ["c", "a", "d"])).toEqual(["a", "c", "d"]);
    expect(stableOrder([], ["x", "y"])).toEqual(["x", "y"]);
    const items = [{ id: "c" }, { id: "a" }, { id: "d" }];
    expect(applyOrder(items, ["a", "c", "d"], (i) => i.id).map((i) => i.id)).toEqual(["a", "c", "d"]);
    expect(applyOrder(items, ["a"], (i) => i.id).map((i) => i.id)).toEqual(["a", "c", "d"]);
  });
});

// ------------------------------------------------------------------ timeline
describe("row action matches the moment (H8, H10)", () => {
  const rules = { noShowGraceMin: 20 };
  const now = Date.parse("2026-12-11T22:40:00Z"); // 5:40 PM New York
  const at = (min: number) => new Date(now + min * 60_000).toISOString();
  it("Seat when here or due within 30 min, nothing for later rows, No-show? past the grace", () => {
    expect(rowAction({ status: "arrived", startsAt: at(120) }, now, rules, true)).toBe("seat");
    expect(rowAction({ status: "confirmed", startsAt: at(30) }, now, rules, true)).toBe("seat");
    expect(rowAction({ status: "confirmed", startsAt: at(31) }, now, rules, true)).toBeNull();
    expect(rowAction({ status: "booked", startsAt: at(-19) }, now, rules, true)).toBe("seat");
    expect(rowAction({ status: "booked", startsAt: at(-20) }, now, rules, true)).toBe("no_show");
    expect(rowAction({ status: "arrived", startsAt: at(-60) }, now, rules, true)).toBe("seat");
    expect(rowAction({ status: "confirmed", startsAt: at(10) }, now, rules, false)).toBeNull();
    expect(rowAction({ status: "seated", startsAt: at(0) }, now, rules, true)).toBeNull();
  });
  it("only a missing card is flagged", () => {
    const pay = (kind: "none" | "card_hold" | "deposit", status: "none" | "card_saved" | "deposit_paid") =>
      ({ kind, status, amountCents: 0, cardLabel: null, mockRef: null, amountPerGuestCents: 0, cancelWindowHours: 24, feePending: false });
    expect(missingCard({ status: "confirmed", payment: pay("card_hold", "card_saved") })).toBe(false);
    expect(missingCard({ status: "confirmed", payment: pay("card_hold", "none") })).toBe(true);
    expect(missingCard({ status: "confirmed", payment: pay("none", "none") })).toBe(false);
    expect(missingCard({ status: "finished", payment: pay("deposit", "none") })).toBe(false);
  });
});

describe("timeline geometry", () => {
  const tz = "America/New_York";
  const periods = snapshotFixture().config.servicePeriods as ServicePeriod[];

  it("spans the service periods in whole local hours, widened by blocks", () => {
    const r = timelineRange(periods, "2026-12-10", tz);
    expect(new Date(r.startMs).toISOString()).toBe("2026-12-10T22:00:00.000Z"); // 5 PM EST
    expect(new Date(r.endMs).toISOString()).toBe("2026-12-11T04:00:00.000Z"); // 11 PM
    expect(r.closed).toBe(false);
    const wide = timelineRange(periods, "2026-12-10", tz, [{ startMs: Date.parse(iso(20, 35)), endMs: Date.parse(iso(22, 35)) }]);
    expect(new Date(wide.startMs).toISOString()).toBe("2026-12-10T20:00:00.000Z");
  });

  it("maps time to x and clamps boxes", () => {
    const r = timelineRange(periods, "2026-12-10", tz);
    expect(xOf(r.startMs + 30 * 60_000, r, 2)).toBe(60);
    expect(timelineWidth(r, 2)).toBe(720);
    expect(blockBox(r.startMs + 60 * 60_000, r.startMs + 180 * 60_000, r, 2)).toEqual({ left: 120, width: 240 });
    expect(blockBox(r.startMs - 60 * 60_000, r.startMs + 5 * 60_000, r, 2, 28)).toEqual({ left: 0, width: 28 });
    expect(blockBox(r.endMs - 10 * 60_000, r.endMs + 60 * 60_000, r, 2)).toEqual({ left: 700, width: 28 });
  });

  it("labels each local hour", () => {
    const r = timelineRange(periods, "2026-12-10", tz);
    const ticks = hourTicks(r, tz);
    expect(ticks[0].label).toBe("5 PM");
    expect(ticks).toHaveLength(7);
  });

  it("builds blocks in time order with over-turn tails and conflicts", () => {
    const snap = snapshotFixture();
    const now = Date.parse(snap.clock.now);
    const blocks = buildTimelineBlocks(snap, "2026-12-10", now);
    const starts = blocks.map((b) => b.startMs);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    const over = blocks.find((b) => b.visitId === "v2")!;
    expect(over.status).toBe("over_time");
    expect(over.overUntilMs).toBe(now);
    // v3 on T1 runs to 23:30Z; r6 (22:45Z) and r1 (23:00Z) on T1 start before that
    expect(blocks.find((b) => b.reservationId === "r6")!.conflict).toBe(true);
    expect(blocks.find((b) => b.reservationId === "r1")!.conflict).toBe(true);
    expect(blocks.find((b) => b.reservationId === "r2")!.conflict).toBe(false);
    // cancelled / finished reservations are not drawn
    expect(blocks.some((b) => b.reservationId === "r4" || b.reservationId === "r5")).toBe(false);
  });
});

// ------------------------------------------------------------------ seat bar
const cand = (label: string, tableIds: string[], extra: Partial<TableCandidate> = {}): TableCandidate => ({
  tableIds,
  combinationId: tableIds.length > 1 ? "combo" : null,
  label,
  minSeats: 1,
  maxSeats: 2,
  score: 0,
  breakdown: { waste: 0, combo: 0, priority: 0, bigKeep: 0, fragmentation: 0, area: 0 },
  freeUntil: null,
  fitsFullTurn: true,
  minutesAvailable: null,
  reasons: ["Exact fit", "Free for the rest of the day"],
  tier: 0,
  assigned: false,
  ...extra,
});
const clock = (isoStr: string) => (isoStr.includes("T01:00") ? "8:00 PM" : "?");

describe("seat bar state", () => {
  it("full turn: normal seat label and reasons", () => {
    const s = seatBarState({ intent: "seat", partySize: 2, durationMin: 120, candidate: cand("T3", ["t3"]), formatClock: clock });
    expect(s).toMatchObject({ tone: "ok", buttonLabel: "Seat at T3", allowShort: false, disabled: false, tableIds: ["t3"] });
    expect(s.reason).toBe("Right size · nothing after");
    // S5: host words, with when they'd finish and who comes next.
    const next = seatBarState({
      intent: "seat",
      partySize: 2,
      durationMin: 120,
      candidate: cand("T3", ["t3"], { assigned: true, freeUntil: "2026-12-11T01:00:00.000Z", reasons: ["Assigned table", "Exact fit", "Free until 8:00 PM"] }),
      formatClock: clock,
      finishLabel: "7:45 PM",
    });
    expect(next.reason).toBe("Their table · finish by 7:45 PM · next party 8:00 PM");
  });

  it("short: honest tight text and Seat anyway with allowShort", () => {
    const c = cand("T6", ["t6"], { fitsFullTurn: false, minutesAvailable: 125, freeUntil: "2026-12-11T01:00:00.000Z" });
    const s = seatBarState({ intent: "seat", partySize: 2, durationMin: 150, candidate: c, formatClock: clock });
    expect(s.tone).toBe("tight");
    expect(s.buttonLabel).toBe("Seat anyway");
    expect(s.allowShort).toBe(true);
    expect(s.reason).toBe("Tight: T6 is booked at 8:00 PM. They'd have 2 h 05 m of a 2 h 30 m turn.");
    const mv = seatBarState({ intent: "move-visit", partySize: 2, durationMin: 150, candidate: c, formatClock: clock });
    expect(mv.buttonLabel).toBe("Move anyway");
    const mb = seatBarState({ intent: "move-booking", partySize: 2, durationMin: 150, candidate: c, formatClock: clock });
    expect(mb.disabled).toBe(true);
  });

  it("too small, occupied and held tables are disabled with a reason", () => {
    const base = { id: "t4", name: "T4", minSeats: 1, maxSeats: 2 };
    const small = seatBarState({ intent: "seat", partySize: 4, durationMin: 150, candidate: null, tapped: { ...base, status: "open" }, formatClock: clock });
    expect(small).toMatchObject({ disabled: true, tone: "blocked" });
    expect(small.reason).toBe("T4 seats 2. Party of 4 needs a bigger table or a combination.");
    const busy = seatBarState({
      intent: "seat",
      partySize: 2,
      durationMin: 120,
      candidate: null,
      tapped: { ...base, name: "T2", status: "seated", occupant: "Ito", minutesRemaining: 85 },
      formatClock: clock,
    });
    expect(busy.reason).toBe("T2 is seated (Ito, 1:25 left).");
    expect(busy.disabled).toBe(true);
    // S4: the disabled button says why instead of reading like a call to action.
    expect(busy.buttonLabel).toBe("T2 is taken");
    expect(small.buttonLabel).toBe("T4 is too small");
    const held = seatBarState({ intent: "seat", partySize: 2, durationMin: 120, candidate: null, tapped: { ...base, status: "held", holdReason: "Owner" }, formatClock: clock });
    expect(held.disabled).toBe(true);
  });

  it("no suggestion at all is a disabled bar", () => {
    const s = seatBarState({ intent: "seat", partySize: 9, durationMin: 180, candidate: null, formatClock: clock });
    expect(s.disabled).toBe(true);
    expect(s.targetLabel).toBeNull();
  });

  it("maps a tapped table to its single entry first, then predefined combos", () => {
    const all = [cand("T5 + T6", ["t5", "t6"]), cand("T6", ["t6"]), cand("T6 + T7", ["t6", "t7"]), cand("T3", ["t3"])];
    expect(candidatesForTable(all, "t6").map((c) => c.label)).toEqual(["T6", "T5 + T6", "T6 + T7"]);
    expect(candidatesForTable(all, "t9")).toEqual([]);
    expect(findCandidate(all, ["t6", "t5"])!.label).toBe("T5 + T6");
  });
});

describe("service name from the bookings, not the weekday (E2)", () => {
  it("Dinner at 5:40 PM; still Dinner at 1:30 AM after a Friday dinner; Weekend Lunch at noon Saturday", async () => {
    const { makeStore, at, DAY, REAL_NOW } = await import("@/lib/server/testkit");
    const { buildSnapshot } = await import("@/lib/server/queries");
    const { addDays } = await import("@/lib/domain/time");
    const { periodLabel } = await import("./serviceLabel");
    const s = makeStore();
    const snapAt = (iso: string) => {
      s.clock.offsetMs = Date.parse(iso) - REAL_NOW;
      return buildSnapshot(s, "loc_demo");
    };
    const evening = snapAt(at("17:40"));
    expect(periodLabel(evening, evening.today, Date.parse(at("17:40")))).toBe("Dinner");
    const late = snapAt(at("01:30", addDays(DAY, 1)));
    expect(late.today).toBe(DAY); // the business day has not rolled over
    expect(periodLabel(late, late.today, Date.parse(at("01:30", addDays(DAY, 1))))).toBe("Dinner");
    const noon = snapAt(at("12:00", addDays(DAY, 1)));
    expect(noon.today).toBe(addDays(DAY, 1));
    expect(periodLabel(noon, noon.today, Date.parse(at("12:00", addDays(DAY, 1))))).toBe("Weekend Lunch");
  });
});
