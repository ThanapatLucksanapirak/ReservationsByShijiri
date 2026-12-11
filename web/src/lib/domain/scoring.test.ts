import { describe, expect, it } from "vitest";
import { addBooking, addHold, addVisit, at, emptyState, makeConfig, onlyTables, tid } from "@/lib/server/testkit";
import { SCORE_WEIGHTS, bestCandidate, checkTables, findCandidates, fittingUnits, seatingUnits, turnMinutes } from "./scoring";

const cfg = makeConfig();
const NOW = at("10:00");
const q = (partySize: number, time = "19:00") => ({ partySize, startsAt: at(time), source: "staff" as const, now: NOW });
const labels = (partySize: number, state = emptyState(), time = "19:00") =>
  findCandidates(cfg, state, q(partySize, time)).map((c) => c.label);

describe("turnMinutes", () => {
  it("looks up the rule for the party size", () => {
    expect(turnMinutes(cfg.turnTimeRules, 1)).toBe(120);
    expect(turnMinutes(cfg.turnTimeRules, 2)).toBe(120);
    expect(turnMinutes(cfg.turnTimeRules, 4)).toBe(150);
    expect(turnMinutes(cfg.turnTimeRules, 6)).toBe(180);
    expect(turnMinutes(cfg.turnTimeRules, 9)).toBe(240);
  });
  it("falls back sensibly outside the rules", () => {
    expect(turnMinutes([], 4)).toBe(120);
    expect(turnMinutes(cfg.turnTimeRules.slice(0, 2), 9)).toBe(150); // largest rule below
    expect(turnMinutes(cfg.turnTimeRules.slice(1), 1)).toBe(150); // smallest rule
  });
});

describe("seating units", () => {
  it("has 10 tables + 6 combinations and 30 seats", () => {
    const units = seatingUnits(cfg);
    expect(units.filter((u) => !u.combinationId)).toHaveLength(10);
    expect(units.filter((u) => u.combinationId)).toHaveLength(6);
    expect(cfg.tables.reduce((n, t) => n + t.maxSeats, 0)).toBe(30);
  });
  it("drops a combination when one member is inactive", () => {
    const c = makeConfig((x) => {
      x.tables.find((t) => t.name === "T6")!.active = false;
    });
    expect(seatingUnits(c).filter((u) => u.combinationId).map((u) => u.label)).toEqual(["T1 + T2", "P1 + P2", "T7 + T8"]);
  });
  it("filters by party size and online flag", () => {
    expect(fittingUnits(cfg, 9, "online").map((u) => u.label)).toEqual(["T7 + T8"]);
    expect(fittingUnits(cfg, 9, "staff").map((u) => u.label)).toEqual(["T7 + T8", "T5 + T6 + T7"]);
    expect(fittingUnits(cfg, 13, "staff")).toEqual([]);
  });
});

describe("findCandidates: tier ordering", () => {
  it("exact-fit single > exact-fit combination > looser fits (party of 4)", () => {
    const c = findCandidates(cfg, emptyState(), q(4));
    expect(c.map((x) => x.label)).toEqual(["T5", "T6", "T7", "T1 + T2", "P1 + P2", "T8"]);
    expect(c.map((x) => x.tier)).toEqual([0, 0, 0, 1, 1, 2]);
    // The weights alone give the same order (Tock tiering falls out of them).
    const byScore = [...c].sort((a, b) => a.score - b.score).map((x) => x.label);
    expect(byScore).toEqual(c.map((x) => x.label));
  });

  it("a party of 2 gets a 2-top first and a 4-top only after all 2-tops", () => {
    const l = labels(2);
    expect(l.slice(0, 6)).toEqual(["T1", "T2", "T3", "T4", "P1", "P2"]);
    expect(l.slice(6)).toEqual(["T5", "T6", "T7"]);
    expect(l).not.toContain("T8"); // min 4
  });

  it("prefers the best fit, not the first free table", () => {
    const state = emptyState();
    for (const t of ["T1", "T2", "T3", "T4", "P1"]) addBooking(state, { tables: [t], start: at("19:00"), minutes: 120 });
    expect(bestCandidate(cfg, state, q(2))?.label).toBe("P2"); // the last free 2-top, not a 4-top
  });

  it("a party of 3 takes a 4-top before joining two 2-tops", () => {
    const c = findCandidates(cfg, emptyState(), q(3));
    expect(c[0].label).toBe("T5");
    expect(c.findIndex((x) => x.label === "T1 + T2")).toBeGreaterThan(c.findIndex((x) => x.label === "T7"));
  });
});

describe("findCandidates: combinations only when needed", () => {
  it("a party of 6 gets the 6-top before any combination", () => {
    expect(labels(6)).toEqual(["T8", "T5 + T6", "T6 + T7"]);
  });
  it("a party of 5 uses a combination only when the 6-top is taken", () => {
    expect(labels(5)[0]).toBe("T8");
    const state = emptyState();
    addBooking(state, { tables: ["T8"], start: at("18:00"), minutes: 180, party: 6 });
    expect(labels(5, state)).toEqual(["T5 + T6", "T6 + T7"]);
  });
  it("a party of 8 has to combine; the combination penalty is 25 per extra table", () => {
    const c = findCandidates(cfg, emptyState(), q(8));
    expect(c.map((x) => x.label)).toEqual(["T5 + T6", "T6 + T7", "T7 + T8"]);
    expect(c[0].breakdown.combo).toBe(SCORE_WEIGHTS.combo);
    expect(c[0].combinationId).toBe("combo_t5_t6");
    const twelve = findCandidates(cfg, emptyState(), q(12));
    expect(twelve[0].breakdown.combo).toBe(2 * SCORE_WEIGHTS.combo);
    expect(twelve[0].tableIds).toEqual([tid("T5"), tid("T6"), tid("T7")]);
  });
  it("never offers a combination whose member is busy", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T6"], start: at("19:30"), minutes: 150, party: 4 });
    expect(labels(8, state)).toEqual(["T7 + T8"]);
  });
});

describe("scoreCandidate: weights", () => {
  it("wasted seats cost 10 each", () => {
    const c = findCandidates(cfg, emptyState(), q(1));
    expect(c[0].breakdown.waste).toBe(10); // 2-top for one guest
    expect(c.find((x) => x.label === "T5")).toBeUndefined(); // min 2
  });

  it("keeps the 6-top for big parties (bigKeep)", () => {
    const c = findCandidates(cfg, emptyState(), q(4));
    const t8 = c.find((x) => x.label === "T8")!;
    expect(t8.breakdown.bigKeep).toBe(2 * SCORE_WEIGHTS.bigKeep);
    expect(t8.reasons.join(" ")).toMatch(/big party/i);
    expect(c.at(-1)?.label).toBe("T8");
    // No bigKeep penalty for a party of 5 on the 6-top.
    expect(findCandidates(cfg, emptyState(), q(5))[0].breakdown.bigKeep).toBe(0);
  });

  it("uses the 6-top for a 4 only when nothing smaller is free", () => {
    const state = emptyState();
    for (const t of ["T5", "T6", "T7"]) addBooking(state, { tables: [t], start: at("19:00"), minutes: 150, party: 4 });
    for (const t of ["T1", "P1"]) addBooking(state, { tables: [t], start: at("19:00"), minutes: 120 });
    expect(labels(4, state)).toEqual(["T8"]);
  });

  it("fragmentation: avoids leaving a gap too short to use", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("19:30"), minutes: 120 }); // T1 would be left with a dead 30 min
    const c = findCandidates(cfg, state, q(2, "17:00"));
    const t1 = c.find((x) => x.label === "T1")!;
    expect(t1.breakdown.fragmentation).toBe(30);
    expect(t1.reasons).toContain("Leaves a 30 min gap");
    expect(c[0].label).toBe("T2"); // T1 has the best priority but loses on the gap
    expect(c.find((x) => x.label === "T2")!.breakdown.fragmentation).toBe(0);
  });

  it("fragmentation: a snug fit against the next booking costs nothing, and the cap is 120", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("19:00"), minutes: 120 });
    expect(findCandidates(cfg, state, q(2, "17:00"))[0].label).toBe("T1"); // back-to-back: no gap
    const gap = emptyState();
    addBooking(gap, { tables: ["T5"], start: at("17:00"), minutes: 30, party: 2 });
    addBooking(gap, { tables: ["T6"], start: at("17:00"), minutes: 30, party: 2 });
    addBooking(gap, { tables: ["T5"], start: at("21:30"), minutes: 60, party: 2 });
    addBooking(gap, { tables: ["T6"], start: at("21:30"), minutes: 60, party: 2 });
    // 18:00-21:00 on T5+T6 leaves 30 min before and after on both tables = 120 dead minutes.
    const combo = findCandidates(cfg, gap, q(6, "18:00")).find((x) => x.label === "T5 + T6")!;
    expect(combo.breakdown.fragmentation).toBe(SCORE_WEIGHTS.fragmentationCap);
  });

  it("area preference adds 15 for the other area", () => {
    const patio = cfg.areas.find((a) => a.name === "Patio")!.id;
    const c = findCandidates(cfg, emptyState(), { ...q(2), preferredAreaId: patio });
    expect(c[0].label).toBe("P1");
    expect(c.find((x) => x.label === "T1")!.breakdown.area).toBe(SCORE_WEIGHTS.area);
    expect(c[0].breakdown.area).toBe(0);
  });

  it("priority breaks ties between equal tables", () => {
    const swapped = makeConfig((x) => {
      x.tables.find((t) => t.name === "T4")!.priority = 0;
    });
    expect(findCandidates(swapped, emptyState(), q(2))[0].label).toBe("T4");
  });

  it("score is the sum of its breakdown", () => {
    for (const c of findCandidates(cfg, emptyState(), q(4))) {
      const b = c.breakdown;
      expect(c.score).toBe(b.waste + b.combo + b.priority + b.bigKeep + b.fragmentation + b.area);
    }
  });
});

describe("findCandidates: walk-in mode", () => {
  const now = at("17:40");
  const walkIn = (partySize: number, allowShort = false) => ({ partySize, startsAt: now, source: "walk_in" as const, now, allowShort });

  it("reports freeUntil, fitsFullTurn and minutesAvailable", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("19:00"), minutes: 120 }); // 80 min away
    addBooking(state, { tables: ["T2"], start: at("20:00"), minutes: 120 }); // 140 min away
    const strict = findCandidates(cfg, state, walkIn(2));
    expect(strict.find((c) => c.label === "T1")).toBeUndefined();
    const t2 = strict.find((c) => c.label === "T2")!;
    expect(t2).toMatchObject({ fitsFullTurn: true, minutesAvailable: 140, freeUntil: at("20:00") });
    expect(t2.reasons).toContain("Free until 8:00 PM");
    expect(strict.find((c) => c.label === "T3")).toMatchObject({ freeUntil: null, minutesAvailable: null });

    const loose = findCandidates(cfg, state, walkIn(2, true));
    const t1 = loose.find((c) => c.label === "T1")!;
    expect(t1).toMatchObject({ fitsFullTurn: false, minutesAvailable: 80, freeUntil: at("19:00") });
    expect(t1.reasons.join(" ")).toContain("Only 80 min");
    expect(loose.at(-1)?.label).toBe("T1"); // short stays are listed last
  });

  it("a table that is occupied right now is never a candidate, even with allowShort", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T1"], seatedAt: at("17:00"), expectedEndAt: at("19:00") });
    addVisit(state, { tables: ["T2"], seatedAt: at("15:30"), expectedEndAt: at("17:30") }); // over time, still there
    const l = findCandidates(cfg, state, walkIn(2, true)).map((c) => c.label);
    expect(l).not.toContain("T1");
    expect(l).not.toContain("T2");
    expect(l).toContain("T3");
  });

  it("a hold counts as the next thing on the table", () => {
    const state = emptyState();
    addHold(state, { table: "P2", start: at("20:00"), end: at("23:00") });
    const p2 = findCandidates(cfg, state, walkIn(2)).find((c) => c.label === "P2")!;
    expect(p2).toMatchObject({ fitsFullTurn: true, freeUntil: at("20:00"), minutesAvailable: 140 });
    // The reason names the hold, not a plain "Free until".
    expect(p2.reasons).toContain("Free until 8:00 PM, then held");
  });

  it("a table whose hold starts inside the party's turn is never offered, not even as a short stay (H2)", () => {
    const state = emptyState();
    addHold(state, { table: "P2", start: at("19:00"), end: at("23:00") }); // 80 min away, turn is 2 h
    addBooking(state, { tables: ["P1"], start: at("19:00"), minutes: 120 }); // same gap, but a booking
    const loose = findCandidates(cfg, state, walkIn(2, true)).map((c) => c.label);
    expect(loose).not.toContain("P2");
    expect(loose).toContain("P1"); // a booking may still be squeezed in knowingly
    expect(findCandidates(cfg, state, walkIn(2)).map((c) => c.label)).not.toContain("P2");
  });

  it("a late booking keeps its table: never a candidate until seated, released or no-show (H3)", () => {
    const state = emptyState();
    const late = addBooking(state, { tables: ["T4"], start: at("15:00"), minutes: 120, status: "confirmed" }); // ended 17:00
    expect(findCandidates(cfg, state, walkIn(2, true)).map((c) => c.label)).not.toContain("T4");
    late.status = "no_show";
    state.reservationTables = state.reservationTables.filter((l) => l.reservationId !== late.id);
    expect(findCandidates(cfg, state, walkIn(2, true)).map((c) => c.label)).toContain("T4");
  });

  it("flags the reservation's own tables as assigned and lists them first", () => {
    const state = emptyState();
    const r = addBooking(state, { tables: ["T3"], start: at("17:45"), minutes: 120 });
    const c = findCandidates(cfg, state, { ...walkIn(2), ignoreReservationId: r.id, assignedTableIds: r.tableIds });
    expect(c[0]).toMatchObject({ label: "T3", assigned: true });
    expect(c[0].reasons[0]).toBe("Assigned table");
  });
});

describe("checkTables (host-chosen tables)", () => {
  const now = at("17:40");
  it("classifies free, short, occupied and inactive", () => {
    const state = emptyState();
    addBooking(state, { tables: ["T1"], start: at("18:00"), minutes: 120 });
    addVisit(state, { tables: ["T2"], seatedAt: at("17:00"), expectedEndAt: at("19:00") });
    const check = (names: string[]) => checkTables(cfg, state, { tableIds: names.map(tid), startsAt: now, durationMin: 120, now });
    expect(check(["T3"])).toMatchObject({ ok: true, reason: "ok", freeUntil: null });
    expect(check(["T1"])).toMatchObject({ ok: false, reason: "short", minutesAvailable: 20, freeUntil: at("18:00") });
    expect(check(["T2"])).toMatchObject({ ok: false, reason: "occupied" });
    expect(check(["T3", "T2"])).toMatchObject({ ok: false, reason: "occupied" });
    expect(check(["tbl_nope"]).reason).toBe("inactive");
    expect(check([]).reason).toBe("inactive");
  });
  it("recognises a predefined combination and accepts ad-hoc sets", () => {
    const state = emptyState();
    expect(checkTables(cfg, state, { tableIds: [tid("T6"), tid("T5")], startsAt: now, durationMin: 180, now }).combinationId).toBe("combo_t5_t6");
    expect(checkTables(cfg, state, { tableIds: [tid("T1"), tid("T4")], startsAt: now, durationMin: 120, now })).toMatchObject({ ok: true, combinationId: null });
  });
  it("only one table config: the single table is the candidate", () => {
    const one = makeConfig((c) => onlyTables(c, ["T8"]));
    expect(findCandidates(one, emptyState(), { partySize: 5, startsAt: at("19:00"), source: "online", now: NOW }).map((c) => c.label)).toEqual(["T8"]);
  });
});
