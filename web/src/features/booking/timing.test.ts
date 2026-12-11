import { describe, expect, it } from "vitest";
import { guestTiming } from "./timing";

const r = {
  startsAt: "2026-12-11T22:30:00.000Z", // 5:30 PM New York
  endsAt: "2026-12-12T00:30:00.000Z", // 7:30 PM
  holdUntil: "2026-12-11T22:50:00.000Z", // + 20 min grace
};
const at = (iso: string) => Date.parse(iso);

describe("guestTiming (usability-02)", () => {
  it("is upcoming before the start", () => {
    expect(guestTiming(r, at("2026-12-11T22:29:00.000Z")).timing).toBe("upcoming");
  });
  it("is late inside the hold, then passed", () => {
    expect(guestTiming(r, at("2026-12-11T22:40:00.000Z"))).toEqual({ timing: "late", holdUntil: r.holdUntil });
    expect(guestTiming(r, at("2026-12-11T22:50:00.000Z")).timing).toBe("passed");
  });
  it("falls back to endsAt when the server omits holdUntil", () => {
    const old = { startsAt: r.startsAt, endsAt: r.endsAt };
    expect(guestTiming(old, at("2026-12-11T23:30:00.000Z"))).toEqual({ timing: "late", holdUntil: null });
    expect(guestTiming(old, at("2026-12-12T00:30:00.000Z")).timing).toBe("passed");
  });
});
