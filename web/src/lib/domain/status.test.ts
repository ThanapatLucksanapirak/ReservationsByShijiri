import { describe, expect, it } from "vitest";
import { addBooking, addHold, addVisit, at, emptyState, makeConfig, tid } from "@/lib/server/testkit";
import {
  RESERVATION_TRANSITIONS,
  canReservationAction,
  canWaitlistAction,
  deriveTableStates,
  isLate,
  isNoShowDue,
  minutesLate,
  nextReservationStatus,
} from "./status";
import type { ReservationAction, ReservationStatus, TableState } from "./types";

const NOW = at("17:40");
const cfg = makeConfig();
const stateOf = (states: TableState[], name: string) => states.find((s) => s.tableId === tid(name))!;

describe("deriveTableStates", () => {
  it("everything is open on an empty floor", () => {
    const states = deriveTableStates(cfg, emptyState(), NOW);
    expect(states).toHaveLength(10);
    expect(states.every((s) => s.status === "open" && s.visitId === null && s.freeUntil === null)).toBe(true);
  });

  it("seated with minutes remaining, over_time with negative minutes", () => {
    const state = emptyState();
    const v1 = addVisit(state, { tables: ["T2"], seatedAt: at("17:05"), expectedEndAt: at("19:05") });
    addVisit(state, { tables: ["P1"], seatedAt: at("15:35"), expectedEndAt: at("17:35") });
    const states = deriveTableStates(cfg, state, NOW);
    expect(stateOf(states, "T2")).toMatchObject({ status: "seated", minutesRemaining: 85, visitId: v1.id });
    expect(stateOf(states, "P1")).toMatchObject({ status: "over_time", minutesRemaining: -5 });
    // Exactly at the expected end the table is still "seated" with 0 left.
    expect(stateOf(deriveTableStates(cfg, state, at("19:05")), "T2")).toMatchObject({ status: "seated", minutesRemaining: 0 });
  });

  it("a party on a combination marks every member table", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T5", "T6"], seatedAt: at("17:00"), expectedEndAt: at("20:00"), party: 6 });
    const states = deriveTableStates(cfg, state, NOW);
    expect(stateOf(states, "T5").status).toBe("seated");
    expect(stateOf(states, "T6").status).toBe("seated");
    expect(stateOf(states, "T7").status).toBe("open");
  });

  it("reserved_soon within the conflict look-ahead (30 min), open before that", () => {
    const state = emptyState();
    const soon = addBooking(state, { tables: ["T1"], start: at("18:00"), minutes: 120 }); // 20 min
    addBooking(state, { tables: ["T7"], start: at("18:30"), minutes: 150, party: 4 }); // 50 min
    const states = deriveTableStates(cfg, state, NOW);
    expect(stateOf(states, "T1")).toMatchObject({
      status: "reserved_soon", nextReservationId: soon.id, nextReservationAt: at("18:00"), freeUntil: at("18:00"),
    });
    expect(stateOf(states, "T7")).toMatchObject({ status: "open", freeUntil: at("18:30"), nextReservationAt: at("18:30") });
    expect(stateOf(deriveTableStates(cfg, state, at("18:00")), "T7").status).toBe("reserved_soon");
  });

  it("a late / arrived party that is not seated yet keeps its table reserved", () => {
    const state = emptyState();
    const late = addBooking(state, { tables: ["T4"], start: at("17:30"), minutes: 120, status: "confirmed" });
    addBooking(state, { tables: ["T3"], start: at("17:45"), minutes: 120, status: "arrived" });
    const states = deriveTableStates(cfg, state, NOW);
    expect(stateOf(states, "T4")).toMatchObject({ status: "reserved_soon", nextReservationId: late.id });
    expect(stateOf(states, "T3").status).toBe("reserved_soon");
  });

  it("a seated table also reports the next reservation behind it", () => {
    const state = emptyState();
    addVisit(state, { tables: ["T2"], seatedAt: at("17:05"), expectedEndAt: at("19:05") });
    const next = addBooking(state, { tables: ["T2"], start: at("19:30"), minutes: 120 });
    expect(stateOf(deriveTableStates(cfg, state, NOW), "T2")).toMatchObject({
      status: "seated", nextReservationId: next.id, freeUntil: at("19:30"),
    });
  });

  it("held while an unreleased hold is upcoming or running; open once released", () => {
    const state = emptyState();
    const hold = addHold(state, { table: "P2", start: at("20:00"), end: at("23:00") });
    expect(stateOf(deriveTableStates(cfg, state, NOW), "P2")).toMatchObject({ status: "held", holdId: hold.id, freeUntil: at("20:00") });
    expect(stateOf(deriveTableStates(cfg, state, at("21:00")), "P2").status).toBe("held");
    expect(stateOf(deriveTableStates(cfg, state, at("23:30")), "P2").status).toBe("open");
    state.holds[0].releasedAt = at("18:00");
    expect(stateOf(deriveTableStates(cfg, state, NOW), "P2")).toMatchObject({ status: "open", holdId: null });
  });

  it("inactive tables are inactive whatever else is going on", () => {
    const off = makeConfig((c) => {
      c.tables.find((t) => t.name === "T3")!.active = false;
    });
    expect(stateOf(deriveTableStates(off, emptyState(), NOW), "T3").status).toBe("inactive");
  });

  it("finished visits and past locks leave the table open", () => {
    const state = emptyState();
    const v = addVisit(state, { tables: ["T1"], seatedAt: at("15:00"), expectedEndAt: at("17:00") });
    v.status = "finished";
    addBooking(state, { tables: ["T2"], start: at("15:00"), minutes: 120 });
    const states = deriveTableStates(cfg, state, NOW);
    expect(stateOf(states, "T1").status).toBe("open");
    expect(stateOf(states, "T2")).toMatchObject({ status: "open", nextReservationId: null });
  });
});

describe("reservation transitions", () => {
  const statuses: ReservationStatus[] = ["booked", "confirmed", "arrived", "seated", "finished", "cancelled", "no_show"];
  const expected: Record<string, ReservationStatus[]> = {
    confirm: ["booked"],
    arrive: ["booked", "confirmed"],
    seat: ["booked", "confirmed", "arrived"],
    finish: ["seated"],
    no_show: ["booked", "confirmed"],
    cancel: ["booked", "confirmed", "arrived"],
    undo: ["arrived", "seated", "cancelled", "no_show"],
  };

  it("matches the status matrix of the plan", () => {
    for (const [action, allowed] of Object.entries(expected)) {
      for (const status of statuses) {
        expect(canReservationAction(status, action as ReservationAction), `${status} -> ${action}`).toBe(allowed.includes(status));
      }
    }
  });

  it("terminal statuses allow nothing but undo / fee review", () => {
    expect(Object.entries(RESERVATION_TRANSITIONS).filter(([, from]) => from.includes("finished"))).toEqual([]);
    const fromCancelled = Object.entries(RESERVATION_TRANSITIONS).filter(([, from]) => from.includes("cancelled")).map(([a]) => a);
    expect(fromCancelled.sort()).toEqual(["charge_fee", "undo", "waive_fee"]);
  });

  it("undo returns to the previous status", () => {
    expect(nextReservationStatus({ status: "cancelled", previousStatus: "confirmed" }, "undo")).toBe("confirmed");
    expect(nextReservationStatus({ status: "no_show", previousStatus: "booked" }, "undo")).toBe("booked");
    expect(nextReservationStatus({ status: "cancelled", previousStatus: "arrived" }, "undo")).toBe("booked");
    expect(nextReservationStatus({ status: "arrived", previousStatus: "confirmed" }, "undo")).toBe("confirmed");
    expect(nextReservationStatus({ status: "booked", previousStatus: null }, "seat")).toBe("seated");
    // Undo of a seat goes back to arrived (the command also checks the visit is still open).
    expect(nextReservationStatus({ status: "seated", previousStatus: "arrived" }, "undo")).toBe("arrived");
  });
});

describe("waitlist transitions", () => {
  it("waiting -> notified -> seated; waiting|notified -> left; left -> waiting", () => {
    expect(canWaitlistAction("waiting", "notify")).toBe(true);
    expect(canWaitlistAction("notified", "notify")).toBe(false);
    expect(canWaitlistAction("waiting", "seat")).toBe(true);
    expect(canWaitlistAction("notified", "seat")).toBe(true);
    expect(canWaitlistAction("seated", "seat")).toBe(false);
    expect(canWaitlistAction("notified", "leave")).toBe(true);
    expect(canWaitlistAction("left", "leave")).toBe(false);
    expect(canWaitlistAction("left", "requeue")).toBe(true);
    expect(canWaitlistAction("seated", "requeue")).toBe(false);
    expect(canWaitlistAction("seated", "update")).toBe(false);
  });
});

describe("late helpers", () => {
  const r = (status: ReservationStatus) => ({ status, startsAt: at("17:30") });
  it("late = booked/confirmed and lateAlertMin past the start", () => {
    expect(isLate(r("confirmed"), at("17:39"), 10)).toBe(false);
    expect(isLate(r("confirmed"), at("17:40"), 10)).toBe(true);
    expect(isLate(r("arrived"), at("18:00"), 10)).toBe(false);
    expect(isLate(r("seated"), at("18:00"), 10)).toBe(false);
    expect(minutesLate(r("booked"), at("17:42"))).toBe(12);
    expect(minutesLate(r("booked"), at("17:00"))).toBe(0);
  });
  it("no-show is due after the grace period", () => {
    expect(isNoShowDue(r("booked"), at("17:49"), 20)).toBe(false);
    expect(isNoShowDue(r("booked"), at("17:50"), 20)).toBe(true);
    expect(isNoShowDue(r("cancelled"), at("19:00"), 20)).toBe(false);
  });
});
