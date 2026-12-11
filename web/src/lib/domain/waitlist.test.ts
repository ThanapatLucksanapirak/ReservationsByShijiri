import { describe, expect, it } from "vitest";
import { addBooking, addHold, addVisit, addWaiting, at, emptyState, makeConfig, onlyTables } from "@/lib/server/testkit";
import { QUOTE_MAX_MIN, activeQueue, competingAhead, quoteWait } from "./waitlist";

const NOW = at("17:40");
const oneTable = makeConfig((c) => onlyTables(c, ["T1"]));

describe("quoteWait", () => {
  it("empty floor: seat now, 0-0 range, no parties ahead", () => {
    const q = quoteWait(makeConfig(), emptyState(), { partySize: 2, now: NOW });
    expect(q).toMatchObject({ canSeatNow: true, minLow: 0, minHigh: 0, partiesAhead: 0, noFit: false, estimatedSeatAt: NOW });
    expect(q.basis).toContain("free now");
  });

  it("full floor: quotes the earliest expected free table, as a 15-minute range", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("16:30"), expectedEndAt: at("18:30") });
    const q = quoteWait(oneTable, state, { partySize: 2, now: NOW });
    expect(q).toMatchObject({ canSeatNow: false, minLow: 50, minHigh: 65, estimatedSeatAt: at("18:30") });
    expect(q.basis).toContain("T1 is expected to be free at 6:30 PM");
  });

  it("picks the table that frees up first", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T1", "T2"]));
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("17:00"), expectedEndAt: at("19:00") });
    addVisit(state, { tables: ["T2"], seatedAt: at("16:15"), expectedEndAt: at("18:15") });
    expect(quoteWait(cfg, state, { partySize: 2, now: NOW })).toMatchObject({ minLow: 35, minHigh: 50, estimatedSeatAt: at("18:15") });
  });

  it("rounds the wait UP to 5 minutes (errs high)", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("16:27"), expectedEndAt: at("18:27") }); // 47 min away
    expect(quoteWait(oneTable, state, { partySize: 2, now: NOW })).toMatchObject({ minLow: 50, minHigh: 65 });
    const exact = emptyState();
    addVisit(exact, { tables: ["T1"], seatedAt: at("16:00"), expectedEndAt: at("18:00") }); // 20 min away
    expect(quoteWait(oneTable, exact, { partySize: 2, now: NOW })).toMatchObject({ minLow: 20, minHigh: 35 });
  });

  it("honours upcoming reservations: a gap shorter than the turn is not a seat", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("16:00"), expectedEndAt: at("18:00") });
    addBooking(state, { tables: ["T1"], start: at("19:00"), minutes: 120 }); // only 60 min between them
    const q = quoteWait(oneTable, state, { partySize: 2, now: NOW });
    // The real estimate is 9:00 PM (200 min): over the 120 min cap, so the quote is clamped and flagged.
    expect(q).toMatchObject({ minLow: 120, minHigh: 120, capped: true, capReason: "max", estimatedSeatAt: at("19:40") });
    expect(q.basis).toContain("over 2 hours");
  });

  it("a table that is free now but reserved too soon cannot be used", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T1", "T2"]));
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("18:00"), minutes: 120 }); // free now, 20 min only
    addVisit(state, { tables: ["T2"], seatedAt: at("16:20"), expectedEndAt: at("18:20") });
    const q = quoteWait(cfg, state, { partySize: 2, now: NOW });
    expect(q.canSeatNow).toBe(false);
    expect(q.estimatedSeatAt).toBe(at("18:20"));
  });

  it("unreleased holds are subtracted too", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["P2"]));
    const state = emptyState();
    addHold(state, { table: "P2", start: at("19:00"), end: at("23:00") });
    // Free only at 11:00 PM: capped (the raw estimate would be 5 h 20 min).
    expect(quoteWait(cfg, state, { partySize: 2, now: NOW })).toMatchObject({ capped: true, minLow: 120 });
    state.holds[0].releasedAt = NOW;
    expect(quoteWait(cfg, state, { partySize: 2, now: NOW }).canSeatNow).toBe(true);
  });

  it("the queue ahead pushes the quote back", () => {
    const state = emptyState();
    addWaiting(state, { party: 2, joinedAt: at("17:30") });
    const q = quoteWait(oneTable, state, { partySize: 2, now: NOW });
    // The party ahead takes T1 now for 120 min; we follow.
    // Exactly 120 min: not capped, but the range never pokes past the cap.
    expect(q).toMatchObject({ partiesAhead: 1, canSeatNow: false, minLow: 120, minHigh: 120, estimatedSeatAt: at("19:40") });
    expect(q.capped).toBeUndefined();
    expect(q.basis).toContain("1 party ahead");
  });

  it("parties ahead only compete for tables they fit", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T1", "T8"]));
    const state = emptyState();
    addWaiting(state, { party: 6, joinedAt: at("17:30") }); // takes the 6-top
    const q = quoteWait(cfg, state, { partySize: 2, now: NOW });
    // W3: the 6 can't use a 2-top, so it is not "ahead" of a party of 2.
    expect(q).toMatchObject({ partiesAhead: 0, canSeatNow: true });
    // ...but a party of 4 that could take the 6-top's place does count for a 6.
    addWaiting(state, { party: 4, joinedAt: at("17:31") });
    expect(quoteWait(cfg, state, { partySize: 6, now: NOW }).partiesAhead).toBe(2);
    expect(quoteWait(cfg, state, { partySize: 2, now: NOW }).partiesAhead).toBe(0);
  });

  it("W3: counts only the parties that compete for this party's tables", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T1", "T2", "T8"]));
    const state = emptyState();
    addWaiting(state, { party: 2, joinedAt: at("17:20") });
    addWaiting(state, { party: 2, joinedAt: at("17:25") });
    addWaiting(state, { party: 5, joinedAt: at("17:30") });
    const big = quoteWait(cfg, state, { partySize: 5, now: NOW });
    expect(big.partiesAhead).toBe(1);
    expect(big.basis).toContain("1 party ahead for these tables");
    expect(competingAhead(cfg, state.waitlist, 2).length).toBe(2);
  });

  it("two free tables and one party ahead: still seat now", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T1", "T2"]));
    const state = emptyState();
    addWaiting(state, { party: 2, joinedAt: at("17:30") });
    expect(quoteWait(cfg, state, { partySize: 2, now: NOW })).toMatchObject({ partiesAhead: 1, canSeatNow: true, minHigh: 0 });
  });

  it("forEntryId counts only the parties ahead of that entry", () => {
    const state = emptyState();
    const first = addWaiting(state, { party: 2, joinedAt: at("17:20") });
    const second = addWaiting(state, { party: 2, joinedAt: at("17:30"), status: "notified" });
    addWaiting(state, { party: 2, joinedAt: at("17:35") });
    expect(quoteWait(oneTable, state, { partySize: 2, now: NOW, forEntryId: first.id })).toMatchObject({ partiesAhead: 0, canSeatNow: true });
    expect(quoteWait(oneTable, state, { partySize: 2, now: NOW, forEntryId: second.id })).toMatchObject({ partiesAhead: 1, minLow: 120 });
    expect(quoteWait(oneTable, state, { partySize: 2, now: NOW }).partiesAhead).toBe(3);
  });

  it("seated and left entries are not in the queue", () => {
    const state = emptyState();
    addWaiting(state, { party: 2, joinedAt: at("17:20"), status: "seated" });
    addWaiting(state, { party: 2, joinedAt: at("17:25"), status: "left" });
    expect(activeQueue(state, "loc_test")).toEqual([]);
    expect(quoteWait(oneTable, state, { partySize: 2, now: NOW }).canSeatNow).toBe(true);
  });

  it("an over-time party is assumed to need 10 more minutes", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("15:35"), expectedEndAt: at("17:35") });
    expect(quoteWait(oneTable, state, { partySize: 2, now: NOW })).toMatchObject({ canSeatNow: false, minLow: 10, minHigh: 25 });
  });

  it("uses a combination for a big party and its longer turn", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T5", "T6"]));
    const state = emptyState();
    addVisit(state, { tables: ["T5"], seatedAt: at("17:00"), expectedEndAt: at("19:30"), party: 4 });
    const q = quoteWait(cfg, state, { partySize: 6, now: NOW });
    expect(q.estimatedSeatAt).toBe(at("19:30"));
    expect(q.basis).toContain("T5 + T6");
  });

  it("says so when no table can ever fit the party", () => {
    const q = quoteWait(makeConfig(), emptyState(), { partySize: 20, now: NOW });
    expect(q).toMatchObject({ noFit: true, canSeatNow: false, estimatedSeatAt: null });
    expect(q.basis).toContain("party of 20");
  });

  it("never quotes more than QUOTE_MAX_MIN, however long the list (stress-01)", () => {
    const state = emptyState();
    for (let i = 0; i < 60; i++) addWaiting(state, { party: 1 + (i % 6), joinedAt: at("17:00") });
    const q = quoteWait(makeConfig(), state, { partySize: 2, now: NOW });
    expect(QUOTE_MAX_MIN).toBe(120);
    expect(q).toMatchObject({ partiesAhead: 60, capped: true, minLow: 120, minHigh: 120 });
    expect(Date.parse(q.estimatedSeatAt as string) - Date.parse(NOW)).toBe(120 * 60_000);
  });

  it("never quotes past today's last seating (9:00 PM in the default config)", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("19:00"), expectedEndAt: at("21:30") });
    const late = at("20:30");
    const q = quoteWait(oneTable, state, { partySize: 2, now: late });
    expect(q).toMatchObject({ capped: true, capReason: "end_of_service", minLow: 30, minHigh: 30, estimatedSeatAt: at("21:00") });
    expect(q.basis).toContain("last seating at 9:00 PM");
    // A wait that ends before the last seating keeps its range, clamped to the cap.
    const ok = emptyState();
    addVisit(ok, { tables: ["T1"], seatedAt: at("18:30"), expectedEndAt: at("20:50") });
    expect(quoteWait(oneTable, ok, { partySize: 2, now: late })).toMatchObject({ minLow: 20, minHigh: 30 });
    expect(quoteWait(oneTable, ok, { partySize: 2, now: late }).capped).toBeUndefined();
  });

  it("seat-now quotes are never capped, even after the last seating", () => {
    const q = quoteWait(oneTable, emptyState(), { partySize: 2, now: at("22:00") });
    expect(q).toMatchObject({ canSeatNow: true, minLow: 0, minHigh: 0 });
    expect(q.capped).toBeUndefined();
  });
});
