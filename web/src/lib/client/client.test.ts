import { describe, expect, it } from "vitest";
import { buildSnapshot } from "@/lib/server/queries";
import { DAY, at, makeStore, tid } from "@/lib/server/testkit";
import { ApiError, isApiError, withQuery } from "./api";
import {
  formatDateLong,
  formatParty,
  formatPhone,
  formatQuote,
  formatRelative,
  formatRemaining,
  formatTime,
  guestName,
} from "./format";
import {
  activeAlerts,
  activeHolds,
  activeVisitForTable,
  activeWaitlist,
  coversForDate,
  guestById,
  reservationsForDate,
  tableLabel,
  tableStateFor,
  tablesForReservation,
  totalSeats,
  upcomingReservations,
  visitForReservation,
  visitName,
} from "./selectors";

describe("format", () => {
  it("formats phones, names, parties, quotes and countdowns", () => {
    expect(formatPhone("+15550100142")).toBe("(555) 010-0142");
    expect(formatPhone("5550100142")).toBe("(555) 010-0142");
    expect(formatPhone("+442079460958")).toBe("+442079460958");
    expect(formatPhone(null)).toBe("");
    expect(guestName({ firstName: "Ava", lastName: "Martin" })).toBe("Ava Martin");
    expect(guestName(null)).toBe("Guest");
    expect(guestName({ firstName: "", lastName: "" }, "Walk-in")).toBe("Walk-in");
    expect(formatParty(1)).toBe("1 guest");
    expect(formatParty(4)).toBe("4 guests");
    expect(formatQuote(0, 0)).toBe("Now");
    expect(formatQuote(20, 35)).toBe("20–35 min");
    expect(formatRemaining(45)).toBe("45 min left");
    expect(formatRemaining(-12)).toBe("12 min over");
    expect(formatRemaining(0)).toBe("Time is up");
  });
  it("formats dates and times in the location zone", () => {
    expect(formatTime(at("19:30"), "America/New_York")).toBe("7:30 PM");
    expect(formatDateLong("2026-12-11")).toBe("Friday, December 11, 2026");
    expect(formatDateLong(at("23:30"), "America/New_York")).toBe("Friday, December 11, 2026");
    expect(formatRelative(at("18:00"), new Date(at("17:40")))).toBe("in 20 min");
    expect(formatRelative(at("17:30"), new Date(at("17:40")))).toBe("10 min ago");
  });
});

describe("api helpers", () => {
  it("builds query strings and exposes field errors", () => {
    expect(withQuery("/api/x", { a: 1, b: "two words", c: null, d: undefined, e: "" })).toBe("/api/x?a=1&b=two+words");
    expect(withQuery("/api/x", {})).toBe("/api/x");
    const err = new ApiError(400, "VALIDATION", "Enter a phone number.", { fields: { "guest.phone": "Enter a phone number." } });
    expect(err.fields).toEqual({ "guest.phone": "Enter a phone number." });
    expect(isApiError(err, "VALIDATION")).toBe(true);
    expect(isApiError(err, "SLOT_TAKEN")).toBe(false);
    expect(isApiError(new Error("x"))).toBe(false);
    expect(new ApiError(409, "SLOT_TAKEN", "gone").fields).toEqual({});
  });
});

describe("selectors on the seeded snapshot", () => {
  const snap = buildSnapshot(makeStore(), "loc_demo");

  it("reservationsForDate sorts by time and filters by status", () => {
    const todays = reservationsForDate(snap, DAY);
    expect(todays).toHaveLength(12);
    expect(todays.map((r) => r.startsAt)).toEqual([...todays.map((r) => r.startsAt)].sort());
    expect(reservationsForDate(snap, DAY, ["seated"])).toHaveLength(2);
    expect(upcomingReservations(snap).every((r) => ["booked", "confirmed", "arrived"].includes(r.status))).toBe(true);
    expect(upcomingReservations(snap)).toHaveLength(8);
    expect(reservationsForDate(snap, "2030-01-01")).toEqual([]);
  });

  it("looks up guests, tables, visits and states", () => {
    expect(guestById(snap, "gst_1")?.firstName).toBe("Ava");
    expect(guestById(snap, null)).toBeNull();
    expect(tableLabel(snap, [tid("T5"), tid("T6")])).toBe("T5 + T6");
    expect(tableLabel(snap.config, [tid("P1")])).toBe("P1");
    expect(tableLabel(snap, [])).toBe("No table");
    expect(activeVisitForTable(snap, tid("T2"))?.id).toBe("vis_1");
    expect(activeVisitForTable(snap, tid("T1"))).toBeNull();
    expect(visitForReservation(snap, "res_1")?.id).toBe("vis_1");
    expect(visitName(snap, snap.visits.find((v) => v.id === "vis_1")!)).toBe("Noah Kim");
    expect(visitName(snap, snap.visits.find((v) => v.id === "vis_3")!)).toBe("Walk-in");
    expect(tableStateFor(snap, tid("P1"))?.status).toBe("over_time");
    const five = snap.reservations.find((r) => r.partySize === 5)!;
    expect(tablesForReservation(snap, five.id).sort()).toEqual([tid("T5"), tid("T6")]);
    const cancelled = snap.reservations.find((r) => r.status === "cancelled")!;
    expect(tablesForReservation(snap, cancelled.id)).toEqual([tid("T4")]); // remembered after release
  });

  it("summarises the queue, holds, alerts and covers", () => {
    expect(activeWaitlist(snap).map((w) => w.id)).toEqual(["wl_1", "wl_2", "wl_3"]);
    expect(activeHolds(snap).map((h) => h.id)).toEqual(["hold_1"]);
    expect(activeAlerts(snap)).toEqual([]);
    expect(totalSeats(snap)).toBe(30);
    expect(coversForDate(snap)).toBe(2 + 4 + 2 + 2 + 2 + 4 + 6 + 2 + 5 + 2);
  });
});
