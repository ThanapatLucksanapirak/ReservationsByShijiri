import { describe, expect, it } from "vitest";
import { buildIcs, escapeIcsText, foldIcsLine, googleCalendarUrl, icsDateTime } from "./ics";

const ev = {
  uid: "SHJ-4F7K@shijiri.demo",
  startsAt: "2026-12-12T00:30:00.000Z",
  endsAt: "2026-12-12T02:30:00.000Z",
  summary: "Dinner at Shijiri · Shijiri Demo",
  location: "123 Example Street, Demo City",
  description: "Reservation SHJ-4F7K for 2 guests.\nManage or cancel: https://example.test/r/abc",
  stamp: "2026-12-10T22:40:00.000Z",
};

describe("ics", () => {
  it("formats UTC date-times", () => {
    expect(icsDateTime("2026-12-12T00:30:00.000Z")).toBe("20261212T003000Z");
    expect(() => icsDateTime("nope")).toThrow();
  });

  it("escapes text values", () => {
    expect(escapeIcsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("builds a VCALENDAR with one VEVENT and CRLF line endings", () => {
    const ics = buildIcs(ev);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("\r\nDTSTART:20261212T003000Z\r\n");
    expect(ics).toContain("\r\nDTEND:20261212T023000Z\r\n");
    expect(ics).toContain("\r\nDTSTAMP:20261210T224000Z\r\n");
    expect(ics).toContain("\r\nUID:SHJ-4F7K@shijiri.demo\r\n");
    expect(ics).toContain("LOCATION:123 Example Street\\, Demo City");
    // no bare LF anywhere
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    // unfolded description keeps the manage url
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("DESCRIPTION:Reservation SHJ-4F7K for 2 guests.\\nManage or cancel: https://example.test/r/abc");
  });

  it("folds long lines at 75 octets without splitting characters", () => {
    const long = "DESCRIPTION:" + "é".repeat(100);
    const folded = foldIcsLine(long);
    const lines = folded.split("\r\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    for (const l of lines.slice(1)) expect(l.startsWith(" ")).toBe(true);
    expect(lines.map((l, i) => (i ? l.slice(1) : l)).join("")).toBe(long);
    expect(foldIcsLine("SHORT:x")).toBe("SHORT:x");
  });

  it("every line of a built calendar is at most 75 octets", () => {
    const ics = buildIcs({ ...ev, description: "x".repeat(400) });
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });

  it("makes a Google Calendar link", () => {
    const url = new URL(googleCalendarUrl(ev));
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe("20261212T003000Z/20261212T023000Z");
    expect(url.searchParams.get("text")).toBe(ev.summary);
  });
});
