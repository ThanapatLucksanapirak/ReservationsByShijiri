import { describe, expect, it } from "vitest";
import { ms } from "@/lib/domain/time";
import { buildSnapshot } from "@/lib/server/queries";
import { REAL_NOW, at, makeStore } from "@/lib/server/testkit";
import { onlineBookingStatus } from "./online";

function statusAt(time: string, mutate?: (s: ReturnType<typeof makeStore>) => void) {
  const s = makeStore();
  mutate?.(s);
  s.clock.offsetMs = Date.parse(at(time)) - REAL_NOW;
  const snap = buildSnapshot(s, "loc_demo");
  return onlineBookingStatus(snap.config, snap, snap.clock.now);
}

describe("onlineBookingStatus", () => {
  it("open: the next online slot is at or after now + cutoff", () => {
    const st = statusAt("17:40");
    expect(st.closedToday).toBe(false);
    expect(st.closedForTonight).toBe(false);
    expect(st.nextSlot).not.toBeNull();
    expect(ms(st.nextSlot!.startsAt)).toBeGreaterThanOrEqual(ms(st.cutoffAt));
    expect(st.cutoffAt).toBe(at("18:40"));
    expect(st.summary).toContain("Online booking is open");
  });

  it("closed for tonight after last seating - cutoff (9:00 PM - 60 min)", () => {
    const st = statusAt("20:01");
    expect(st.nextSlot).toBeNull();
    expect(st.closedForTonight).toBe(true);
    expect(st.summary).toContain("closed for tonight");
    expect(st.nextDay).not.toBeNull();
  });

  it("follows a non-default cutoff", () => {
    const st = statusAt("20:01", (s) => {
      s.bookingRules[0].sameDayCutoffMin = 30;
    });
    expect(st.closedForTonight).toBe(false);
    expect(ms(st.nextSlot!.startsAt)).toBeGreaterThanOrEqual(ms(at("20:31")));
  });

  it("after service", () => {
    const st = statusAt("23:30");
    expect(st.closedForTonight).toBe(true);
    expect(st.summary).toContain("Service is over");
  });
});
