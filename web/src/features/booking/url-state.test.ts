import { describe, expect, it } from "vitest";
import {
  backLabel,
  bookHref,
  parseBookingQuery,
  previousStep,
  resolveStep,
  stepLabel,
  toQueryString,
} from "./url-state";

describe("parseBookingQuery", () => {
  it("reads valid params", () => {
    const q = parseBookingQuery(new URLSearchParams("loc=loc_demo&date=2026-12-12&party=4&time=19:30&step=details"));
    expect(q).toEqual({ loc: "loc_demo", date: "2026-12-12", party: 4, time: "19:30", step: "details", token: null });
  });
  it("drops malformed values", () => {
    const q = parseBookingQuery({ loc: "<x>", date: "2026-13-01", party: "0", time: "25:00", step: "pay", token: "a" });
    expect(q).toEqual({ loc: null, date: null, party: null, time: null, step: null, token: null });
    expect(parseBookingQuery({ party: "41" }).party).toBeNull();
    expect(parseBookingQuery({ party: ["3", "5"] }).party).toBe(3);
  });
});

describe("toQueryString / bookHref", () => {
  it("orders keys and skips empty values", () => {
    expect(toQueryString({ step: "when", party: 2, loc: "loc_demo", time: null })).toBe("loc=loc_demo&party=2&step=when");
    expect(bookHref({})).toBe("/book");
  });
  it("round-trips", () => {
    const q = { loc: "loc_demo", date: "2026-12-12", party: 6, time: "20:00", step: "reserve" as const, token: null };
    expect(parseBookingQuery(new URLSearchParams(toQueryString(q)))).toEqual(q);
  });
});

describe("step labels", () => {
  it("counts only visible steps", () => {
    expect(stepLabel("where", false)).toBe("Step 1 of 4");
    expect(stepLabel("when", false)).toBe("Step 2 of 4");
    expect(stepLabel("when", true)).toBe("Step 1 of 3");
    expect(stepLabel("reserve", true)).toBe("Step 3 of 3");
    expect(stepLabel("done", true)).toBeNull();
    expect(stepLabel("where", true)).toBeNull();
  });
  it("Back goes one visible step back", () => {
    expect(previousStep("where", false)).toBeNull();
    expect(previousStep("when", false)).toBe("where");
    expect(previousStep("when", true)).toBeNull();
    expect(previousStep("reserve", true)).toBe("details");
    expect(previousStep("done", false)).toBeNull();
    expect(backLabel("when")).toBe("Back to choose a date and time");
  });
});

describe("resolveStep", () => {
  const base = { loc: "loc_demo", date: "2026-12-12", party: 2, time: "19:30", step: null, token: null };
  const ctx = { hasLocation: true, skipWhere: true, detailsComplete: true };
  it("needs a location first", () => {
    expect(resolveStep({ ...base, loc: null }, { ...ctx, hasLocation: false, skipWhere: false })).toBe("where");
  });
  it("defaults to When when a location is known", () => {
    expect(resolveStep(base, ctx)).toBe("when");
    expect(resolveStep({ ...base, step: "where" }, ctx)).toBe("where");
  });
  it("never skips a missing time or missing details", () => {
    expect(resolveStep({ ...base, time: null, step: "details" }, ctx)).toBe("when");
    expect(resolveStep({ ...base, step: "reserve" }, { ...ctx, detailsComplete: false })).toBe("details");
    expect(resolveStep({ ...base, step: "reserve" }, ctx)).toBe("reserve");
  });
  it("shows the confirmation only with a token", () => {
    expect(resolveStep({ ...base, step: "done" }, ctx)).toBe("when");
    expect(resolveStep({ ...base, step: "done", token: "tok_abcdef" }, ctx)).toBe("done");
  });
});
