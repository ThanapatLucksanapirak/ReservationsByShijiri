import { describe, expect, it } from "vitest";
import { addBooking, addVisit, addWaiting, at, emptyState, makeConfig, onlyTables, TZ } from "@/lib/server/testkit";
import type { PublicWaitlistStatus, TableCandidate, WaitlistEntry } from "@/lib/domain/types";
import {
  adjustedQuote,
  allocateFits,
  candidateKey,
  classifySeatResult,
  graceInfo,
  guestAnnouncement,
  guestWaitView,
  leftCopy,
  minutesSince,
  finishByMs,
  formatQuote,
  isNearFit,
  quoteRangeText,
  walkInDefaultName,
  shortLine,
  splitWaitlist,
  waitedInfo,
} from "./model";

const MIN = 60_000;
const t0 = Date.parse(at("17:40"));

function entry(over: Partial<WaitlistEntry> = {}): WaitlistEntry {
  return {
    id: "wl_x", locationId: "loc_test", guestId: null, token: "tok", name: "Tanaka", phone: null, partySize: 2,
    notes: "", smsConsent: false, status: "waiting", leftReason: null, quotedMinLow: 20, quotedMinHigh: 30,
    quotedAt: at("17:20"), joinedAt: at("17:20"), notifiedAt: null, seatedAt: null, leftAt: null, visitId: null,
    ...over,
  };
}

function cand(over: Partial<TableCandidate>): TableCandidate {
  return {
    tableIds: ["tbl_t6"], combinationId: null, label: "T6", minSeats: 2, maxSeats: 4, score: 1,
    breakdown: { waste: 0, combo: 0, priority: 0, bigKeep: 0, fragmentation: 0, area: 0 },
    freeUntil: null, fitsFullTurn: true, minutesAvailable: null, reasons: ["Exact fit", "Free until 8:00 PM"], tier: 0,
    assigned: false, ...over,
  };
}

describe("elapsed and over-quote", () => {
  it("counts whole minutes and never goes negative", () => {
    expect(minutesSince(at("17:20"), t0)).toBe(20);
    expect(minutesSince(at("17:50"), t0)).toBe(0);
    expect(minutesSince(null, t0)).toBe(0);
  });

  it("builds the waited line from the STORED quote", () => {
    const w = waitedInfo(entry(), t0);
    expect(w).toEqual({ waitedMin: 20, overQuote: false, text: "quoted 20–30 · ~10 min left" });
    // W7: the host line says what is left, like the guest page.
    expect(waitedInfo(entry({ joinedAt: at("17:28") }), t0).text).toBe("quoted 20–30 · ~8–18 left");
    expect(waitedInfo(entry({ joinedAt: at("17:10") }), t0).text).toBe("waited 30 min · quoted 20–30");
  });

  it("flags over quote only past the high end", () => {
    expect(waitedInfo(entry({ joinedAt: at("17:10") }), t0).overQuote).toBe(false); // exactly 30
    expect(waitedInfo(entry({ joinedAt: at("17:09") }), t0).overQuote).toBe(true);
    expect(waitedInfo(entry({ joinedAt: at("16:20") }), t0).text).toBe("waited 1 h 20 min · quoted 20–30");
  });

  it("handles a zero quote and a single-value quote", () => {
    expect(waitedInfo(entry({ quotedMinLow: 0, quotedMinHigh: 0 }), t0).text).toBe("waited 20 min · quoted now");
    expect(waitedInfo(entry({ quotedMinLow: 15, quotedMinHigh: 15 }), t0).text).toBe("waited 20 min · quoted 15");
    expect(waitedInfo(entry({ quotedMinLow: 25, quotedMinHigh: 25 }), t0).text).toBe("quoted 25 · ~5 min left");
    expect(quoteRangeText(20, 30)).toBe("20–30 min");
    expect(quoteRangeText(0, 0)).toBe("now");
  });

  it("formats every quote as h min, collapses near-hour ranges and caps past 2 hours", () => {
    expect(formatQuote(20, 30)).toEqual({ text: "20–30 min", capped: false });
    expect(formatQuote(40, 75)).toEqual({ text: "40 min – 1 h 15 min", capped: false });
    expect(formatQuote(110, 125)).toEqual({ text: "About 2 hours", capped: false });
    expect(formatQuote(55, 65)).toEqual({ text: "About 1 hour", capped: false });
    expect(formatQuote(60, 60)).toEqual({ text: "1 h", capped: false });
    expect(formatQuote(230, 245)).toEqual({ text: "Over 2 hours", capped: true });
    expect(formatQuote(950, 965).capped).toBe(true);
    expect(formatQuote(100, 135).capped).toBe(true);
    expect(formatQuote(30, 45, { capped: true }).capped).toBe(true);
    expect(formatQuote(120, 120).capped).toBe(true);
    expect(waitedInfo(entry({ quotedMinLow: 230, quotedMinHigh: 245 }), t0).text).toBe("waited 20 min · quoted 2 h+");
    expect(waitedInfo(entry({ quotedMinLow: 70, quotedMinHigh: 85 }), t0).text).toBe("quoted 1 h 10 min – 1 h 25 min · ~50–65 left");
  });

  it("grace countdown after notify", () => {
    expect(graceInfo(at("17:36"), t0, 10)).toMatchObject({ sinceMin: 4, leftMin: 6, expired: false, text: "4 of 10 min" });
    expect(graceInfo(at("17:30"), t0, 10)).toMatchObject({ expired: true, text: "Grace over" });
    expect(graceInfo(at("17:27"), t0, 10)).toMatchObject({ expired: true, walkedAway: false, text: "Grace over · 3 min late" });
    // W8: past twice the reply window the row offers "Remove · walked away".
    expect(graceInfo(at("17:20"), t0, 10).walkedAway).toBe(true);
  });
});

describe("ordering and positions", () => {
  it("orders the live queue by join time and numbers positions from 1", () => {
    const list = [
      entry({ id: "wl_3", joinedAt: at("17:33") }),
      entry({ id: "wl_1", joinedAt: at("17:10"), status: "notified" }),
      entry({ id: "wl_2", joinedAt: at("17:28") }),
      entry({ id: "wl_9", joinedAt: at("17:00"), status: "left", leftAt: at("17:15") }),
      entry({ id: "wl_8", joinedAt: at("17:01"), status: "seated", seatedAt: at("17:20") }),
      entry({ id: "wl_7", joinedAt: at("17:05"), locationId: "loc_other" }),
      entry({ id: "wl_6", joinedAt: at("17:00", "2026-12-10"), status: "left", leftAt: at("18:00", "2026-12-10") }),
    ];
    const s = splitWaitlist(list, "loc_test", "2026-12-11", TZ);
    expect(s.active.map((w) => w.id)).toEqual(["wl_1", "wl_2", "wl_3"]);
    expect([...s.positions.entries()]).toEqual([["wl_1", 1], ["wl_2", 2], ["wl_3", 3]]);
    // done tonight: today only, most recent first
    expect(s.done.map((w) => w.id)).toEqual(["wl_8", "wl_9"]);
  });

  it("breaks join-time ties by id", () => {
    const s = splitWaitlist([entry({ id: "wl_10" }), entry({ id: "wl_2" })], "loc_test", "2026-12-11", TZ);
    expect(s.active.map((w) => w.id)).toEqual(["wl_2", "wl_10"]);
  });
});

describe("walk-in result classification", () => {
  it("fits: best plus up to two alternatives", () => {
    const r = classifySeatResult({
      candidates: [cand({ label: "T6" }), cand({ label: "T7", tableIds: ["tbl_t7"] }), cand({ label: "T8", tableIds: ["tbl_t8"] })],
      all: [],
    });
    expect(r.kind).toBe("fits");
    if (r.kind === "fits") {
      expect(r.best.label).toBe("T6");
      expect(r.alternatives.map((c) => c.label)).toEqual(["T7", "T8"]);
    }
  });

  it("short: only tables free now but needed sooner, longest stay first", () => {
    const r = classifySeatResult({
      candidates: [],
      all: [
        cand({ label: "T7", tableIds: ["tbl_t7"], fitsFullTurn: false, minutesAvailable: 50, freeUntil: at("18:30") }),
        cand({ label: "T3", tableIds: ["tbl_t3"], fitsFullTurn: false, minutesAvailable: 80, freeUntil: at("19:00") }),
        cand({ label: "T4", tableIds: ["tbl_t4"], fitsFullTurn: false, minutesAvailable: 0, freeUntil: at("17:40") }),
      ],
    });
    expect(r.kind).toBe("short");
    if (r.kind === "short") {
      expect(r.short.map((c) => c.label)).toEqual(["T3", "T7"]);
      expect(shortLine(r.short[1], TZ, 120)).toBe("T7 is booked at 6:30 PM · they'd have 50 min of a 2 h turn");
    }
  });

  it("none: nothing at all, or no data yet", () => {
    expect(classifySeatResult({ candidates: [], all: [] }).kind).toBe("none");
    expect(classifySeatResult(undefined).kind).toBe("none");
  });

  it("candidate key is the sorted table set", () => {
    expect(candidateKey({ tableIds: ["tbl_t6", "tbl_t5"] })).toBe("tbl_t5+tbl_t6");
  });
});

describe("walk-in near fit (W2) and default name (H12)", () => {
  it("a short table within nearFitMin of the full turn is a near fit; 0 turns it off", () => {
    const t6 = cand({ fitsFullTurn: false, minutesAvailable: 139, freeUntil: at("20:00") });
    expect(isNearFit(t6, 150, 15)).toBe(true); // 11 min short
    expect(isNearFit(t6, 150, 10)).toBe(false);
    expect(isNearFit(t6, 150, 0)).toBe(false);
    expect(isNearFit(cand({ fitsFullTurn: false, minutesAvailable: 50 }), 150, 15)).toBe(false);
    expect(isNearFit(cand({}), 150, 15)).toBe(false); // a full fit is not a "near" fit
  });
  it("finish by = next booking minus the buffer", () => {
    const t6 = cand({ fitsFullTurn: false, minutesAvailable: 139, freeUntil: at("20:00") });
    expect(finishByMs(t6, 0)).toBe(Date.parse(at("20:00")));
    expect(finishByMs(t6, 15)).toBe(Date.parse(at("19:45")));
    expect(finishByMs(cand({}), 0)).toBeNull();
  });
  it("names a walk-in by size and table", () => {
    expect(walkInDefaultName(2, "T6")).toBe("Walk-in · 2 · T6");
  });
});

describe("a table fits now (allocation)", () => {
  it("never promises the same table to two parties; notified parties claim first", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T6"]));
    const state = emptyState();
    const a = addWaiting(state, { party: 2, joinedAt: at("17:00") });
    const b = addWaiting(state, { party: 2, joinedAt: at("17:10"), status: "notified" });
    const fits = allocateFits(cfg, state, [a, b], at("17:40"));
    expect(fits.has(b.id)).toBe(true);
    expect(fits.get(b.id)?.label).toBe("T6");
    expect(fits.has(a.id)).toBe(false);
  });

  it("ignores tables needed before the full turn ends", () => {
    const cfg = makeConfig((c) => onlyTables(c, ["T6", "T7"]));
    const state = emptyState();
    addBooking(state, { tables: ["T6"], start: at("18:30"), minutes: 120 });
    addVisit(state, { tables: ["T7"], seatedAt: at("17:00"), expectedEndAt: at("19:00") });
    const w = addWaiting(state, { party: 2, joinedAt: at("17:20") });
    expect(allocateFits(cfg, state, [w], at("17:40")).size).toBe(0);
  });
});

describe("quote adjust", () => {
  it("shifts the live range and clamps", () => {
    expect(adjustedQuote(20, 35, 0)).toEqual({ low: 20, high: 35 });
    expect(adjustedQuote(20, 35, 5)).toEqual({ low: 25, high: 40 });
    expect(adjustedQuote(5, 20, -10)).toEqual({ low: 0, high: 10 });
    expect(adjustedQuote(0, 0, -5)).toEqual({ low: 0, high: 0 });
  });
});

describe("which quote the guest sees (QUOTE RULE)", () => {
  const base: Pick<PublicWaitlistStatus, "joinedAt" | "quotedMinLow" | "quotedMinHigh" | "estimatedSeatAt" | "location"> = {
    joinedAt: at("17:30"),
    quotedMinLow: 20,
    quotedMinHigh: 30,
    estimatedSeatAt: null,
    location: { id: "loc_test", name: "Test", address: "", phone: "", timeZone: TZ, isMock: true },
  };

  it("shows the stored range counted down in 5-minute steps", () => {
    expect(guestWaitView(base, Date.parse(at("17:30"))).rangeText).toBe("About 20–30 min");
    expect(guestWaitView(base, Date.parse(at("17:40"))).rangeText).toBe("About 10–20 min");
    expect(guestWaitView(base, Date.parse(at("17:43"))).rangeText).toBe("About 5–20 min");
    expect(guestWaitView(base, Date.parse(at("18:00"))).rangeText).toBe("Any moment now");
  });

  it("adds 'Estimated seating around' only when the live estimate is inside the promise", () => {
    const inside = guestWaitView({ ...base, estimatedSeatAt: at("17:55") }, t0);
    expect(inside.estimateText).toBe("Estimated seating around 5:55 PM");
    expect(inside.runningLong).toBe(false);
  });

  it("never shows a multi-hour live number: it says 'running longer' instead", () => {
    const v = guestWaitView({ ...base, estimatedSeatAt: at("21:30") }, t0);
    expect(v.estimateText).toBeNull();
    expect(v.runningLong).toBe(true);
    expect(v.rangeText).toBe("About 10–20 min");
  });

  it("never prints a multi-hour stored quote either", () => {
    const long = { ...base, quotedMinLow: 230, quotedMinHigh: 245 };
    expect(guestWaitView(long, Date.parse(at("17:30"))).rangeText).toBe("More than 2 hours");
    expect(guestWaitView({ ...base, quotedMinLow: 90, quotedMinHigh: 140 }, Date.parse(at("17:30"))).rangeText).toBe(
      "More than 2 hours",
    );
    expect(guestWaitView(long, Date.parse(at("17:30"))).capped).toBe(true);
    expect(guestWaitView({ ...base, quotedMinLow: 110, quotedMinHigh: 125 }, Date.parse(at("17:30"))).rangeText).toBe(
      "About 2 hours",
    );
  });

  it("is running long once past the promised high end", () => {
    expect(guestWaitView(base, Date.parse(at("18:05"))).runningLong).toBe(true);
  });

  it("announcement and left copy", () => {
    expect(guestAnnouncement(1, "About 10–20 min")).toBe("1 party ahead of you. About 10–20 min.");
    expect(guestAnnouncement(0, "Any moment now")).toBe("You're next. Any moment now.");
    expect(leftCopy("guest_cancelled").heading).toBe("You've left the waitlist");
    expect(leftCopy("no_response").heading).toBe("We released your spot");
    expect(leftCopy("walked_away").heading).toBe("You're no longer on the waitlist");
    expect(leftCopy("removed").heading).toBe("You're no longer on the waitlist");
  });
});

describe("timing sanity", () => {
  it("uses minute granularity", () => {
    expect(minutesSince(at("17:39"), t0 + 59_000)).toBe(1);
    expect(minutesSince(at("17:39"), t0 - MIN + 1)).toBe(0);
  });
});
