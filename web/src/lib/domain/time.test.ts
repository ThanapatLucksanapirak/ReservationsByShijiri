import { describe, expect, it } from "vitest";
import {
  addDays,
  addMinutes,
  diffDays,
  diffMinutes,
  formatDate,
  formatDuration,
  formatLocalDateLong,
  formatTime,
  formatWeekdays,
  generateSlots,
  isLocalDate,
  isLocalTime,
  isValidTimeZone,
  localDateOf,
  overlaps,
  slotBucketStart,
  tzOffsetMs,
  utcToLocal,
  weekdayOf,
  zonedToUtc,
} from "./time";
import type { ServicePeriod } from "./types";

const dinner: ServicePeriod = {
  id: "sp", locationId: "loc", name: "Dinner", weekdays: [0, 1, 2, 3, 4, 5, 6], opensAt: "17:00", closesAt: "23:00",
  firstSeating: "17:00", lastSeating: "21:00", slotIntervalMin: 15, maxCoversPerSlot: null, maxPartiesPerSlot: null, active: true,
};

describe("zonedToUtc", () => {
  it("converts New York winter and summer times (EST -5, EDT -4)", () => {
    expect(zonedToUtc("2026-12-11", "19:30", "America/New_York")).toBe("2026-12-12T00:30:00.000Z");
    expect(zonedToUtc("2026-07-04", "19:30", "America/New_York")).toBe("2026-07-04T23:30:00.000Z");
  });

  it("converts zones other than the server's: Tokyo (+9, no DST) and London (GMT / BST)", () => {
    expect(zonedToUtc("2026-12-11", "19:30", "Asia/Tokyo")).toBe("2026-12-11T10:30:00.000Z");
    expect(zonedToUtc("2026-01-15", "12:00", "Europe/London")).toBe("2026-01-15T12:00:00.000Z");
    expect(zonedToUtc("2026-07-15", "12:00", "Europe/London")).toBe("2026-07-15T11:00:00.000Z");
  });

  it("is correct on both sides of the US spring-forward day (2026-03-08)", () => {
    expect(zonedToUtc("2026-03-08", "01:30", "America/New_York")).toBe("2026-03-08T06:30:00.000Z"); // still EST
    expect(zonedToUtc("2026-03-08", "03:30", "America/New_York")).toBe("2026-03-08T07:30:00.000Z"); // EDT
    expect(zonedToUtc("2026-03-08", "19:00", "America/New_York")).toBe("2026-03-08T23:00:00.000Z");
  });

  it("maps a wall time inside the spring-forward gap to the instant after the gap", () => {
    // 02:30 does not exist on 2026-03-08 in New York.
    expect(zonedToUtc("2026-03-08", "02:30", "America/New_York")).toBe("2026-03-08T07:30:00.000Z");
  });

  it("is correct on the US fall-back day (2026-11-01) and picks the first 01:30", () => {
    expect(zonedToUtc("2026-11-01", "01:30", "America/New_York")).toBe("2026-11-01T05:30:00.000Z"); // EDT occurrence
    expect(zonedToUtc("2026-11-01", "03:00", "America/New_York")).toBe("2026-11-01T08:00:00.000Z"); // EST
    expect(zonedToUtc("2026-11-01", "19:00", "America/New_York")).toBe("2026-11-02T00:00:00.000Z");
  });

  it("handles the London clock changes (2026-03-29 and 2026-10-25)", () => {
    expect(zonedToUtc("2026-03-29", "00:30", "Europe/London")).toBe("2026-03-29T00:30:00.000Z");
    expect(zonedToUtc("2026-03-29", "12:00", "Europe/London")).toBe("2026-03-29T11:00:00.000Z");
    expect(zonedToUtc("2026-10-25", "12:00", "Europe/London")).toBe("2026-10-25T12:00:00.000Z");
  });

  it("round-trips through utcToLocal in several zones", () => {
    for (const tz of ["America/New_York", "Asia/Tokyo", "Europe/London", "Australia/Adelaide", "Asia/Kolkata"]) {
      for (const date of ["2026-01-10", "2026-03-08", "2026-06-21", "2026-11-01"]) {
        const local = utcToLocal(zonedToUtc(date, "18:45", tz), tz);
        expect(local.date).toBe(date);
        expect(local.time).toBe("18:45");
      }
    }
  });

  it("rejects malformed input", () => {
    expect(() => zonedToUtc("2026-1-1", "10:00", "UTC")).toThrow();
    expect(() => zonedToUtc("2026-01-01", "ten", "UTC")).toThrow();
  });
});

describe("local date helpers", () => {
  it("localDateOf uses the location zone, not UTC", () => {
    // 00:30 UTC on the 12th is still the 11th in New York and already the 12th in Tokyo.
    expect(localDateOf("2026-12-12T00:30:00.000Z", "America/New_York")).toBe("2026-12-11");
    expect(localDateOf("2026-12-12T00:30:00.000Z", "Asia/Tokyo")).toBe("2026-12-12");
    expect(localDateOf("2026-12-11T16:00:00.000Z", "Asia/Tokyo")).toBe("2026-12-12");
  });

  it("weekdayOf is pure calendar math", () => {
    expect(weekdayOf("2026-12-11")).toBe(5); // Friday
    expect(weekdayOf("2026-12-13")).toBe(0); // Sunday
    expect(weekdayOf("2024-02-29")).toBe(4); // leap day, Thursday
  });

  it("addDays and diffDays cross months, years and DST days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-12-11", "2027-02-09")).toBe(60);
    expect(diffDays("2026-03-07", "2026-03-09")).toBe(2);
  });

  it("tzOffsetMs reports the offset in force at an instant", () => {
    expect(tzOffsetMs("2026-12-11T12:00:00Z", "America/New_York")).toBe(-5 * 3_600_000);
    expect(tzOffsetMs("2026-07-11T12:00:00Z", "America/New_York")).toBe(-4 * 3_600_000);
    expect(tzOffsetMs("2026-07-11T12:00:00Z", "Asia/Kolkata")).toBe(5.5 * 3_600_000);
  });

  it("validates dates, times and zones", () => {
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2028-02-29")).toBe(true);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(isLocalTime("23:59")).toBe(true);
    expect(isLocalTime("24:00")).toBe(false);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });
});

describe("minute math and overlap", () => {
  it("addMinutes / diffMinutes work on instants", () => {
    expect(addMinutes("2026-12-11T23:30:00.000Z", 45)).toBe("2026-12-12T00:15:00.000Z");
    expect(diffMinutes("2026-12-12T00:15:00.000Z", "2026-12-11T23:30:00.000Z")).toBe(45);
  });

  it("a 2-hour stay across the fall-back hour is still 120 real minutes", () => {
    const start = zonedToUtc("2026-11-01", "00:30", "America/New_York");
    const end = addMinutes(start, 120);
    expect(utcToLocal(end, "America/New_York").time).toBe("01:30"); // the second 01:30
    expect(diffMinutes(end, start)).toBe(120);
  });

  it("overlaps uses half-open intervals: back-to-back turns do not overlap", () => {
    const a = "2026-12-11T22:00:00.000Z";
    const b = "2026-12-12T00:00:00.000Z";
    const c = "2026-12-12T02:00:00.000Z";
    expect(overlaps(a, b, b, c)).toBe(false);
    expect(overlaps(a, b, addMinutes(b, -1), c)).toBe(true);
    expect(overlaps(a, c, b, addMinutes(b, 5))).toBe(true);
  });
});

describe("formatting", () => {
  it("formats in the location zone", () => {
    expect(formatTime("2026-12-12T00:30:00.000Z", "America/New_York")).toBe("7:30 PM");
    expect(formatTime("2026-12-12T00:30:00.000Z", "Asia/Tokyo")).toBe("9:30 AM");
    expect(formatTime("2026-12-11T05:05:00.000Z", "America/New_York")).toBe("12:05 AM");
    expect(formatDate("2026-12-12T00:30:00.000Z", "America/New_York")).toBe("Fri, Dec 11");
    expect(formatLocalDateLong("2026-12-11")).toBe("Friday, December 11, 2026");
  });

  it("formats durations and weekday sets", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(150)).toBe("2 h 30 min");
    expect(formatWeekdays([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(formatWeekdays([6, 0])).toBe("Sat – Sun");
    expect(formatWeekdays([1, 3, 5])).toBe("Mon, Wed, Fri");
  });
});

describe("slot generation", () => {
  it("makes 15-minute slots from first to last seating inclusive", () => {
    const slots = generateSlots(dinner, "2026-12-11", "America/New_York");
    expect(slots).toHaveLength(17);
    expect(slots[0]).toEqual({ localTime: "17:00", startsAt: "2026-12-11T22:00:00.000Z" });
    expect(slots[16]).toEqual({ localTime: "21:00", startsAt: "2026-12-12T02:00:00.000Z" });
  });

  it("uses the right offset on a DST change day and in another zone", () => {
    const ny = generateSlots(dinner, "2026-03-08", "America/New_York");
    expect(ny[0].startsAt).toBe("2026-03-08T21:00:00.000Z"); // 17:00 EDT
    const tokyo = generateSlots(dinner, "2026-03-08", "Asia/Tokyo");
    expect(tokyo[0].startsAt).toBe("2026-03-08T08:00:00.000Z");
    expect(tokyo).toHaveLength(17);
  });

  it("never emits two slots for the same instant when the wall clock skips an hour", () => {
    const night: ServicePeriod = { ...dinner, opensAt: "01:00", firstSeating: "01:00", lastSeating: "04:00", closesAt: "05:00", slotIntervalMin: 30 };
    const slots = generateSlots(night, "2026-03-08", "America/New_York");
    expect(new Set(slots.map((s) => s.startsAt)).size).toBe(slots.length);
  });

  it("slotBucketStart floors an instant to its slot", () => {
    const t = zonedToUtc("2026-12-11", "19:10", "America/New_York");
    expect(slotBucketStart(dinner, t, "America/New_York")).toBe(zonedToUtc("2026-12-11", "19:00", "America/New_York"));
    expect(slotBucketStart(dinner, zonedToUtc("2026-12-11", "16:00", "America/New_York"), "America/New_York")).toBeNull();
  });
});
