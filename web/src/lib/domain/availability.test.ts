import { describe, expect, it } from "vitest";
import { addBooking, addHold, addVisit, at, DAY, emptyState, makeConfig, onlyTables, tid } from "@/lib/server/testkit";
import { checkSlot, getAvailability, nearestOpenSlots } from "./availability";
import { addDays } from "./time";
import type { AvailabilityResult } from "./types";

const MORNING = at("10:00"); // long before service: no cutoff effects
const slot = (r: AvailabilityResult, time: string) => {
  const s = r.slots.find((x) => x.localTime === time);
  if (!s) throw new Error(`no slot ${time}`);
  return s;
};
const open = (r: AvailabilityResult) => r.slots.filter((s) => s.available).map((s) => s.localTime);

describe("getAvailability: full-turn rule", () => {
  const cfg = makeConfig((c) => onlyTables(c, ["T1"]));

  it("offers every slot from first to last seating on an empty floor", () => {
    const r = getAvailability(cfg, emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(r.slots).toHaveLength(17);
    expect(r.slots.every((s) => s.available && s.reason === null)).toBe(true);
    expect(r.slots[0].localTime).toBe("17:00");
    expect(r.slots[0].label).toBe("5:00 PM");
    expect(r.slots[0].durationMin).toBe(120);
  });

  it("a 19:00 lock blocks a 2-hour slot at 17:30 on that table, but not 17:00", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("19:00"), minutes: 120 });
    const r = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(slot(r, "17:00").available).toBe(true); // ends exactly at 19:00
    expect(slot(r, "17:15")).toMatchObject({ available: false, reason: "no_table" });
    expect(slot(r, "17:30")).toMatchObject({ available: false, reason: "no_table" });
    expect(slot(r, "19:00").available).toBe(false);
    expect(slot(r, "20:45").available).toBe(false);
    expect(slot(r, "21:00").available).toBe(true); // table free again at 21:00
    expect(open(r)).toEqual(["17:00", "21:00"]);
  });

  it("the reset buffer is added after each turn", () => {
    const buffered = makeConfig((c) => {
      onlyTables(c, ["T1"]);
      c.bookingRules.bufferMin = 15;
    });
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("19:15"), minutes: 120 });
    const r = getAvailability(buffered, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(slot(r, "17:00").available).toBe(true); // 17:00 + 120 + 15 = 19:15
    expect(slot(r, "17:15").available).toBe(false);
  });

  it("longer turn times for bigger parties block more slots", () => {
    const four = makeConfig((c) => onlyTables(c, ["T5"]));
    const state = emptyState();
    addBooking(state, { tables: ["T5"], start: at("20:00"), minutes: 150, party: 4 });
    const r2 = getAvailability(four, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    const r4 = getAvailability(four, state, { date: DAY, partySize: 4, source: "online", now: MORNING });
    expect(open(r2)).toEqual(["17:00", "17:15", "17:30", "17:45", "18:00"]); // 120 min
    expect(open(r4)).toEqual(["17:00", "17:15", "17:30"]); // 150 min
    expect(slot(r4, "17:30").durationMin).toBe(150);
  });

  it("cancelled and no-show reservations do not block", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("19:00"), minutes: 120, status: "cancelled" });
    addBooking(state, { tables: ["T1"], start: at("18:00"), minutes: 120, status: "no_show" });
    const r = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(r.slots.every((s) => s.available)).toBe(true);
  });

  it("a seated visit blocks until its expected end", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("17:20"), expectedEndAt: at("19:20") });
    const r = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "staff", now: at("17:40") });
    expect(slot(r, "19:15").available).toBe(false);
    expect(slot(r, "19:30").available).toBe(true);
  });

  it("an over-time visit counts as leaving now: later slots stay bookable", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("15:35"), expectedEndAt: at("17:35") });
    const r = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "staff", now: at("17:40") });
    expect(slot(r, "17:45").available).toBe(true);
    expect(slot(r, "17:30")).toMatchObject({ available: false, reason: "no_table" }); // still sitting there
  });

  it("ignoreReservationId frees the reservation's own lock (modify flow)", () => {
    const state = emptyState();
    const mine = addBooking(state, { tables: ["T1"], start: at("19:00"), minutes: 120 });
    const r = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING, ignoreReservationId: mine.id });
    expect(slot(r, "19:30").available).toBe(true);
  });
});

describe("getAvailability: service periods and seating window", () => {
  it("never offers a time after last seating", () => {
    const r = getAvailability(makeConfig(), emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(r.slots.at(-1)?.localTime).toBe("21:00");
    expect(r.slots.some((s) => s.localTime > "21:00")).toBe(false);
  });

  it("moving last seating changes the slot list", () => {
    const cfg = makeConfig((c) => {
      c.servicePeriods[0].lastSeating = "19:30";
    });
    const r = getAvailability(cfg, emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(r.slots.at(-1)?.localTime).toBe("19:30");
    expect(r.slots).toHaveLength(11);
  });

  it("includes Weekend Lunch on Saturday but not on Friday", () => {
    const fri = getAvailability(makeConfig(), emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING });
    const sat = getAvailability(makeConfig(), emptyState(), { date: addDays(DAY, 1), partySize: 2, source: "online", now: MORNING });
    expect(fri.slots.some((s) => s.localTime === "12:00")).toBe(false);
    expect(sat.slots.filter((s) => s.servicePeriodId === "sp_weekend_lunch")).toHaveLength(9); // 11:30..13:30
    expect(sat.slots[0].localTime).toBe("11:30");
  });

  it("a day with no service period is closed and points to the next open days", () => {
    const cfg = makeConfig((c) => {
      c.servicePeriods = [{ ...c.servicePeriods[0], weekdays: [1, 2, 3, 4, 5] }];
    });
    const saturday = addDays(DAY, 1);
    const r = getAvailability(cfg, emptyState(), { date: saturday, partySize: 2, source: "online", now: MORNING });
    expect(r.closed).toBe(true);
    expect(r.slots).toEqual([]);
    expect(r.alternatives.map((a) => a.date)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]); // Mon-Wed
    expect(checkSlot(cfg, emptyState(), { startsAt: at("19:00", saturday), partySize: 2, source: "online", now: MORNING }).reason).toBe("closed");
  });

  it("an inactive service period is ignored", () => {
    const cfg = makeConfig((c) => {
      c.servicePeriods[0].active = false;
    });
    expect(getAvailability(cfg, emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING }).closed).toBe(true);
  });

  it("uses the location's time zone and survives a DST change day", () => {
    const r = getAvailability(makeConfig(), emptyState(), { date: "2026-03-08", partySize: 2, source: "staff", now: at("09:00", "2026-03-08") });
    expect(r.slots).toHaveLength(17 + 9); // Sunday: lunch + dinner
    expect(slot(r, "17:00").startsAt).toBe("2026-03-08T21:00:00.000Z"); // EDT
    expect(slot(r, "11:30").startsAt).toBe("2026-03-08T15:30:00.000Z");
  });
});

describe("getAvailability: booking window, cutoff, past", () => {
  const cfg = makeConfig();

  it("online bookings stop at the booking window; staff may go further", () => {
    const inside = addDays(DAY, 60);
    const outside = addDays(DAY, 61);
    expect(getAvailability(cfg, emptyState(), { date: inside, partySize: 2, source: "online", now: MORNING }).slots.every((s) => s.available)).toBe(true);
    const r = getAvailability(cfg, emptyState(), { date: outside, partySize: 2, source: "online", now: MORNING });
    expect(r.slots.every((s) => !s.available && s.reason === "outside_window")).toBe(true);
    expect(r.alternatives).toEqual([]);
    expect(getAvailability(cfg, emptyState(), { date: outside, partySize: 2, source: "staff", now: MORNING }).slots.every((s) => s.available)).toBe(true);
  });

  it("same-day cutoff applies online (60 min) and is bypassed by staff", () => {
    const now = at("17:40");
    const online = getAvailability(cfg, emptyState(), { date: DAY, partySize: 2, source: "online", now });
    expect(slot(online, "17:30")).toMatchObject({ available: false, reason: "past" });
    expect(slot(online, "18:30")).toMatchObject({ available: false, reason: "cutoff" });
    expect(slot(online, "18:45").available).toBe(true); // >= 18:40
    const staff = getAvailability(cfg, emptyState(), { date: DAY, partySize: 2, source: "staff", now });
    expect(slot(staff, "17:45").available).toBe(true);
    expect(slot(staff, "17:30").available).toBe(true); // within the 15 min staff tolerance
    expect(slot(staff, "17:15")).toMatchObject({ available: false, reason: "past" });
  });

  it("yesterday is entirely in the past", () => {
    const r = getAvailability(cfg, emptyState(), { date: addDays(DAY, -1), partySize: 2, source: "online", now: MORNING });
    expect(r.slots.every((s) => s.reason === "past")).toBe(true);
    expect(r.alternatives[0].date).toBe(addDays(DAY, 1));
  });
});

describe("getAvailability: pacing", () => {
  it("caps covers starting in one slot (10)", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T5"], start: at("19:00"), minutes: 150, party: 4 });
    addBooking(state, { tables: ["T6"], start: at("19:00"), minutes: 150, party: 4 });
    const cfg = makeConfig();
    expect(slot(getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING }), "19:00").available).toBe(true); // 10
    expect(slot(getAvailability(cfg, state, { date: DAY, partySize: 3, source: "online", now: MORNING }), "19:00")).toMatchObject({
      available: false,
      reason: "pacing",
    });
    // The neighbouring slot has its own budget.
    expect(slot(getAvailability(cfg, state, { date: DAY, partySize: 3, source: "online", now: MORNING }), "19:15").available).toBe(true);
  });

  it("caps parties starting in one slot (4)", () => {
    const state = emptyState();
    for (const t of ["T1", "T2", "T3", "T4"]) addBooking(state, { tables: [t], start: at("18:00"), minutes: 120, party: 1 });
    const r = getAvailability(makeConfig(), state, { date: DAY, partySize: 1, source: "online", now: MORNING });
    expect(slot(r, "18:00")).toMatchObject({ available: false, reason: "pacing" });
  });

  it("cancelled bookings free pacing; staff can override pacing but never a table conflict", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T5"], start: at("19:00"), minutes: 150, party: 4 });
    addBooking(state, { tables: ["T6"], start: at("19:00"), minutes: 150, party: 4 });
    addBooking(state, { tables: ["T7"], start: at("19:00"), minutes: 150, party: 4, status: "cancelled" });
    const cfg = makeConfig();
    const q = { startsAt: at("19:00"), partySize: 4, now: MORNING };
    expect(checkSlot(cfg, state, { ...q, source: "staff" }).reason).toBe("pacing");
    const overridden = checkSlot(cfg, state, { ...q, source: "staff", overridePacing: true });
    expect(overridden.ok).toBe(true);
    expect(overridden.candidates[0].label).toBe("T7");
    expect(checkSlot(cfg, state, { ...q, source: "online", overridePacing: true }).reason).toBe("pacing"); // online can never override
  });
});

describe("getAvailability: party size limits and table flags", () => {
  it("parties above the online maximum get callUs and no slots", () => {
    const r = getAvailability(makeConfig(), emptyState(), { date: DAY, partySize: 9, source: "online", now: MORNING });
    expect(r.callUs).toBe(true);
    expect(r.slots).toEqual([]);
    expect(r.alternatives).toEqual([]);
  });

  it("staff can book 9+ on staff-only combinations (pacing counts covers, so 12 needs an override)", () => {
    const capped = getAvailability(makeConfig(), emptyState(), { date: DAY, partySize: 12, source: "staff", now: MORNING });
    expect(capped.callUs).toBe(false);
    expect(slot(capped, "19:00")).toMatchObject({ available: false, reason: "pacing", durationMin: 240 });
    const r = getAvailability(makeConfig(), emptyState(), { date: DAY, partySize: 12, source: "staff", now: MORNING, overridePacing: true });
    expect(slot(r, "19:00")).toMatchObject({ available: true, durationMin: 240 });
    const c = checkSlot(makeConfig(), emptyState(), { startsAt: at("19:00"), partySize: 12, source: "staff", now: MORNING, overridePacing: true });
    expect(c.candidates.map((x) => x.label)).toEqual(["T5 + T6 + T7"]);
    // A party of 9 fits the pacing cap and the online-bookable T7 + T8 is preferred (fewer tables).
    const nine = checkSlot(makeConfig(), emptyState(), { startsAt: at("19:00"), partySize: 9, source: "staff", now: MORNING });
    expect(nine.candidates.map((x) => x.label)).toEqual(["T7 + T8", "T5 + T6 + T7"]);
  });

  it("online never uses tables or combinations that are not online-bookable", () => {
    const cfg = makeConfig((c) => {
      onlyTables(c, ["T1", "T2"]);
      c.tables[0].onlineBookable = false; // T1
      c.combinations[0].onlineBookable = false; // T1+T2
    });
    const state = emptyState();
    addBooking(state, { tables: ["T2"], start: at("19:00"), minutes: 120 });
    const online = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(slot(online, "19:00")).toMatchObject({ available: false, reason: "no_table" });
    expect(slot(getAvailability(cfg, state, { date: DAY, partySize: 2, source: "staff", now: MORNING }), "19:00").available).toBe(true);
    expect(getAvailability(cfg, emptyState(), { date: DAY, partySize: 4, source: "online", now: MORNING }).slots.some((s) => s.available)).toBe(false);
  });

  it("inactive tables are never offered", () => {
    const cfg = makeConfig((c) => {
      onlyTables(c, ["T1"]);
      c.tables[0].active = false;
    });
    const r = getAvailability(cfg, emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(r.slots.every((s) => s.reason === "no_table")).toBe(true);
  });
});

describe("getAvailability: holds and combinations", () => {
  it("an unreleased hold blocks the table; a released hold does not", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["P2"]));
    const held = emptyState();
    addHold(held, { table: "P2", start: at("20:00"), end: at("23:00") });
    const r = getAvailability(cfg, held, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(slot(r, "18:00").available).toBe(true); // 18:00-20:00 fits before the hold
    expect(slot(r, "18:15")).toMatchObject({ available: false, reason: "no_table" });
    expect(slot(r, "20:30").available).toBe(false);

    const released = emptyState();
    addHold(released, { table: "P2", start: at("20:00"), end: at("23:00"), released: true });
    expect(getAvailability(cfg, released, { date: DAY, partySize: 2, source: "online", now: MORNING }).slots.every((s) => s.available)).toBe(true);
  });

  it("a booking on one member table blocks the combination", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T5", "T6"]));
    const state = emptyState();
    addBooking(state, { tables: ["T5"], start: at("19:00"), minutes: 150, party: 4 });
    const six = getAvailability(cfg, state, { date: DAY, partySize: 6, source: "online", now: MORNING });
    expect(slot(six, "18:00")).toMatchObject({ available: false, reason: "no_table" }); // 18:00-21:00 hits T5 at 19:00
    expect(slot(six, "17:00")).toMatchObject({ available: false, reason: "no_table" });
    // T6 alone still takes a party of 4.
    expect(slot(getAvailability(cfg, state, { date: DAY, partySize: 4, source: "online", now: MORNING }), "19:00").available).toBe(true);
  });

  it("a booking on a combination blocks every member table", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T5", "T6"]));
    const state = emptyState();
    addBooking(state, { tables: ["T5", "T6"], start: at("19:00"), minutes: 180, party: 6 });
    const two = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(slot(two, "19:30")).toMatchObject({ available: false, reason: "no_table" });
    expect(slot(two, "17:00").available).toBe(true);
    expect(checkSlot(cfg, state, { startsAt: at("19:30"), partySize: 2, source: "staff", now: MORNING }).candidates).toEqual([]);
  });

  it("combination members come back as soon as the booking is gone", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T5", "T6"]));
    const state = emptyState();
    addBooking(state, { tables: ["T5", "T6"], start: at("19:00"), minutes: 180, party: 6, status: "cancelled" });
    expect(slot(getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING }), "19:30").available).toBe(true);
  });
});

describe("getAvailability: alternatives and payment policy", () => {
  it("lists up to three following dates when the date has no opening", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T1"]));
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("17:00"), minutes: 360 }); // one long private booking
    addBooking(state, { tables: ["T1"], start: at("17:00", addDays(DAY, 1)), minutes: 360 });
    addBooking(state, { tables: ["T1"], start: at("11:30", addDays(DAY, 1)), minutes: 300 });
    const r = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(r.slots.some((s) => s.available)).toBe(false);
    expect(r.alternatives.map((a) => a.date)).toEqual(["2026-12-13", "2026-12-14", "2026-12-15"]); // tomorrow is full too
    expect(r.alternatives[0].slots.every((s) => s.available)).toBe(true);
  });

  it("gives no alternatives when the date still has openings", () => {
    const r = getAvailability(makeConfig(), emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(r.alternatives).toEqual([]);
  });

  it("nearestOpenSlots returns open times around the requested one, in time order", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T1"]));
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("19:00"), minutes: 120 });
    const r = getAvailability(cfg, state, { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(nearestOpenSlots(r, at("19:00"), 5).map((s) => s.localTime)).toEqual(["17:00", "21:00"]);
  });

  it("carries the matched payment rule and the exact policy text", () => {
    const cfg = makeConfig();
    const small = getAvailability(cfg, emptyState(), { date: DAY, partySize: 2, source: "online", now: MORNING });
    expect(small.paymentRule?.kind).toBe("card_hold");
    expect(small.policyText).toContain("$25 per guest");
    const big = getAvailability(cfg, emptyState(), { date: DAY, partySize: 6, source: "online", now: MORNING });
    expect(big.paymentRule?.kind).toBe("deposit");
    expect(big.policyText).toContain("A deposit of $20 per guest");
  });

  it("checkSlot rejects a time that is not on the slot grid for online, accepts it for staff", () => {
    const cfg = makeConfig();
    expect(checkSlot(cfg, emptyState(), { startsAt: at("19:07"), partySize: 2, source: "online", now: MORNING }).reason).toBe("not_a_slot");
    expect(checkSlot(cfg, emptyState(), { startsAt: at("19:07"), partySize: 2, source: "staff", now: MORNING }).ok).toBe(true);
    expect(checkSlot(cfg, emptyState(), { startsAt: at("21:30"), partySize: 2, source: "staff", now: MORNING }).reason).toBe("not_a_slot");
    expect(checkSlot(cfg, emptyState(), { startsAt: at("19:00"), partySize: 2, source: "online", now: MORNING }).candidates[0].tableIds).toEqual([tid("T1")]);
  });
});
