import { describe, expect, it } from "vitest";
import { getAvailability } from "@/lib/domain/availability";
import { deriveTableStates } from "@/lib/domain/status";
import { addDays, localDateOf, overlaps } from "@/lib/domain/time";
import { validateConfig } from "@/lib/domain/validation";
import { quoteWait } from "@/lib/domain/waitlist";
import { DEFAULT_LOCATION_ID } from "@/lib/client/location";
import { buildSnapshot } from "./queries";
import { SEED, assertNoOverlappingLocks, defaultDemoNow } from "./seed";
import { engineState, getConfig, nowIso } from "./store";
import { DAY, REAL_NOW, at, makeStore, tid } from "./testkit";

describe("seed", () => {
  const s = makeStore();
  const cfg = getConfig(s, SEED.locationId);
  const state = engineState(s, SEED.locationId);

  it("has exactly ONE location: Shijiri Demo, clearly mock, in New York time", () => {
    expect(s.locations).toHaveLength(1);
    expect(s.locations[0]).toMatchObject({
      id: "loc_demo", name: "Shijiri Demo", isMock: true, active: true, timeZone: "America/New_York", squareLocationId: "MOCK-SQ-LOC-1",
    });
    expect(s.organization).toMatchObject({ name: "Shijiri Restaurant Group (Mock)", isMock: true });
    expect(DEFAULT_LOCATION_ID).toBe(SEED.locationId);
  });

  it("has 10 tables / 30 seats, 6 combinations, 2 areas", () => {
    expect(cfg.tables).toHaveLength(10);
    expect(cfg.tables.reduce((n, t) => n + t.maxSeats, 0)).toBe(30);
    expect(cfg.combinations.map((c) => c.name)).toEqual(["T1 + T2", "P1 + P2", "T5 + T6", "T6 + T7", "T7 + T8", "T5 + T6 + T7"]);
    expect(cfg.combinations.find((c) => c.name === "T5 + T6 + T7")?.onlineBookable).toBe(false);
    expect(cfg.areas.map((a) => a.name)).toEqual(["Dining Room", "Patio"]);
    expect(cfg.tables.every((t) => t.locationId === "loc_demo")).toBe(true);
  });

  it("has the planned service periods, turn times, booking and payment rules", () => {
    expect(cfg.servicePeriods.map((p) => [p.name, p.firstSeating, p.lastSeating, p.maxCoversPerSlot, p.maxPartiesPerSlot])).toEqual([
      ["Dinner", "17:00", "21:00", 10, 4],
      ["Weekend Lunch", "11:30", "13:30", 10, null],
    ]);
    expect(cfg.turnTimeRules.map((r) => r.minutes)).toEqual([120, 150, 180, 240]);
    expect(cfg.bookingRules).toMatchObject({
      bookingWindowDays: 60, minPartySize: 1, maxOnlinePartySize: 8, sameDayCutoffMin: 60, bufferMin: 0, holdReleaseMin: 120,
      lateAlertMin: 10, noShowGraceMin: 20, overTurnAlertMin: 10, conflictLookaheadMin: 30, waitlistNotifyGraceMin: 10,
    });
    expect(cfg.paymentRules.map((r) => [r.kind, r.minParty, r.maxParty, r.amountPerGuestCents, r.cancelWindowHours, r.policyVersion])).toEqual([
      ["deposit", 6, null, 2000, 48, "deposit-v1"],
      ["card_hold", 1, 5, 2500, 24, "hold-v1"],
    ]);
    expect(validateConfig(cfg)).toEqual({});
  });

  it("starts the demo clock at today 17:40 location time", () => {
    expect(nowIso(s)).toBe(at("17:40"));
    expect(defaultDemoNow(REAL_NOW)).toBe(at("17:40"));
    expect(s.clock.isReal).toBe(false);
    // Late in the UTC day it is still "today" at the location.
    expect(defaultDemoNow(Date.UTC(2026, 11, 12, 3, 0, 0))).toBe(at("17:40"));
  });

  it("has no overlapping locks on any table", () => {
    expect(() => assertNoOverlappingLocks(s)).not.toThrow();
    for (const a of s.reservationTables) {
      for (const b of s.reservationTables) {
        if (a === b || a.tableId !== b.tableId || a.reservationId === b.reservationId) continue;
        expect(overlaps(a.startsAt, a.endsAt, b.startsAt, b.endsAt), `${a.reservationId} vs ${b.reservationId}`).toBe(false);
      }
    }
  });

  it("every active reservation holds a lock and every released one holds none", () => {
    for (const r of s.reservations) {
      const locks = s.reservationTables.filter((l) => l.reservationId === r.id);
      const active = ["booked", "confirmed", "arrived", "seated"].includes(r.status);
      expect(locks.length > 0, `${r.id} ${r.status}`).toBe(active);
      if (active) expect(locks.map((l) => l.tableId).sort()).toEqual([...r.tableIds].sort());
    }
  });

  it("has 12 guests with the planned tags; guests are shared (no locationId)", () => {
    expect(s.guests).toHaveLength(12);
    expect(s.guests.filter((g) => g.tags.includes("VIP"))).toHaveLength(1);
    expect(s.guests.some((g) => g.tags.includes("Allergy: shellfish"))).toBe(true);
    expect(s.guests.filter((g) => g.tags.includes("Regular")).length).toBeGreaterThanOrEqual(2);
    expect(s.guests.find((g) => g.noShowCount === 2)).toBeDefined();
    expect(s.guests.every((g) => !("locationId" in g) && g.email?.endsWith("@example.com") && g.phone.startsWith("+1555010"))).toBe(true);
  });

  it("has today's planned activity", () => {
    const today = s.reservations.filter((r) => r.date === DAY);
    const count = (status: string) => today.filter((r) => r.status === status).length;
    expect(today).toHaveLength(12);
    expect(count("seated")).toBe(2);
    expect(count("arrived")).toBe(1);
    expect(count("cancelled")).toBe(1);
    expect(count("no_show")).toBe(1);
    expect(s.visits.filter((v) => v.status === "seated")).toHaveLength(3);
    const six = today.find((r) => r.partySize === 6)!;
    expect(six.payment).toMatchObject({ kind: "deposit", status: "deposit_paid", amountCents: 12000 });
    expect(six.tableIds).toEqual([tid("T8")]);
    const five = today.find((r) => r.partySize === 5)!;
    expect(five.combinationId).toBe("combo_t5_t6");
    expect(s.reservations.filter((r) => r.date === addDays(DAY, 1))).toHaveLength(5);
    expect(s.reservations.filter((r) => r.date === addDays(DAY, 2))).toHaveLength(3);
    expect(s.reservations.every((r) => r.locationId === "loc_demo" && localDateOf(r.startsAt, "America/New_York") === r.date)).toBe(true);
  });

  it("derives the expected floor at 17:40", () => {
    const states = Object.fromEntries(deriveTableStates(cfg, state, nowIso(s)).map((t) => [cfg.tables.find((x) => x.id === t.tableId)!.name, t]));
    expect(states.T2.status).toBe("seated");
    expect(states.T5.status).toBe("seated");
    expect(states.P1).toMatchObject({ status: "over_time", minutesRemaining: -5 });
    expect(states.T3.status).toBe("reserved_soon"); // arrived, waiting to sit
    expect(states.T4.status).toBe("reserved_soon"); // 17:30, late
    expect(states.T1.status).toBe("reserved_soon"); // 18:00
    // Open only when the gap takes the shortest turn that fits the table (2 h for 2-tops, 2 h 30 for T8).
    expect(states.T7).toMatchObject({ status: "reserved_soon", freeUntil: at("18:30") }); // 50 min
    expect(states.T6).toMatchObject({ status: "open", freeUntil: at("20:00") }); // 2 h 20 m
    expect(states.T8).toMatchObject({ status: "reserved_soon", freeUntil: at("19:00") }); // 1 h 20 m
    // Free until the 8:00 hold, long enough for a 2 h turn: "Open until 8:00 · held after".
    expect(states.P2).toMatchObject({ status: "open", holdId: "hold_1", freeUntil: at("20:00"), freeUntilKind: "hold" });
  });

  it("has the hold, the waitlist, outbox and audit rows", () => {
    expect(s.holds).toEqual([expect.objectContaining({ id: "hold_1", tableId: tid("P2"), startsAt: at("20:00"), endsAt: at("23:00"), releasedAt: null })]);
    expect(s.waitlist.map((w) => [w.status, w.partySize, w.quotedMinLow, w.quotedMinHigh])).toEqual([
      ["notified", 2, 15, 30],
      ["waiting", 2, 20, 30],
      ["waiting", 4, 45, 60],
    ]);
    expect(s.outbox.filter((m) => m.kind === "booking_confirmation").length).toBeGreaterThanOrEqual(20);
    expect(s.outbox.some((m) => m.kind === "waitlist_table_ready")).toBe(true);
    expect(s.outbox.some((m) => m.status === "skipped_no_consent")).toBe(true); // guest without SMS consent
    expect(s.outbox.find((m) => m.kind === "waitlist_joined")?.body).toMatch(/\/w\/demowait/);
    expect(s.audit.length).toBeGreaterThan(20);
    expect(s.alerts).toEqual([]);
  });

  it("tomorrow's 19:00 slot is full (pacing) and nearby times are open", () => {
    const r = getAvailability(cfg, state, { date: addDays(DAY, 1), partySize: 2, source: "online", now: nowIso(s) });
    const slot = (t: string) => r.slots.find((x) => x.localTime === t)!;
    expect(slot("19:00")).toMatchObject({ available: false, reason: "pacing" });
    expect(slot("18:45").available).toBe(true);
    expect(slot("19:15").available).toBe(true);
  });

  it("gives a sensible live wait quote for the seeded floor", () => {
    const q = quoteWait(cfg, state, { partySize: 2, now: nowIso(s) });
    expect(q.partiesAhead).toBe(3);
    expect(q.noFit).toBe(false);
    expect(q.minHigh).toBeGreaterThanOrEqual(q.minLow);
  });

  it("is deterministic: two stores seeded at the same instant are identical", () => {
    const a = buildSnapshot(makeStore(), "loc_demo");
    const b = buildSnapshot(makeStore(), "loc_demo");
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
