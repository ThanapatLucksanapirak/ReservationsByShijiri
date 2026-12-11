import { describe, expect, it } from "vitest";
import { validateConfig } from "@/lib/domain/validation";
import { buildDefaultConfig } from "@/lib/server/seed";
import type { Location, LocationConfig, PaymentRule, Table, TurnTimeRule } from "@/lib/domain/types";
import {
  centsToDollarsInput,
  comboName,
  countChanges,
  deepEqual,
  errorsFor,
  fieldId,
  findFreeSpot,
  floorTotals,
  largestSeatable,
  mergeSection,
  moveItem,
  nextPolicyVersion,
  nextTableName,
  nextTurnRange,
  nudgeRect,
  overlappingPairs,
  parseDollars,
  parseIntInput,
  parseOptionalInt,
  partiesPhrase,
  partyRangeText,
  sectionInfo,
  selectFloor,
  stableKey,
  suggestComboSeats,
  timeZoneLabel,
  timeZoneOptions,
  toConfigBody,
  toggleWeekday,
  validateTurnRanges,
  wordingChanged,
} from "./model";

const location: Location = {
  id: "loc_x",
  organizationId: "org",
  name: "Test",
  isMock: true,
  active: true,
  address: "",
  phone: "",
  timeZone: "America/New_York",
  currency: "USD",
  squareLocationId: null,
};

function config(): LocationConfig {
  return { location, ...buildDefaultConfig(location, "x") };
}

const rule = (minParty: number, maxParty: number, minutes = 120): TurnTimeRule => ({
  id: `turn_${minParty}`,
  locationId: "loc_x",
  minParty,
  maxParty,
  minutes,
});

describe("draft diffing", () => {
  it("deepEqual treats NaN as equal and ignores undefined keys", () => {
    expect(deepEqual({ a: Number.NaN }, { a: Number.NaN })).toBe(true);
    expect(deepEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(deepEqual([1, { x: [2] }], [1, { x: [2] }])).toBe(true);
    expect(deepEqual([1, 2], [2, 1])).toBe(false);
    expect(deepEqual(null, {})).toBe(false);
  });

  it("countChanges counts edited, added and removed rows", () => {
    const base = [rule(1, 2), rule(3, 4)];
    expect(countChanges(base, base)).toBe(0);
    expect(countChanges(base, [rule(1, 2, 105), rule(3, 4)])).toBe(1);
    expect(countChanges(base, [rule(1, 2)])).toBe(1);
    expect(countChanges(base, [...base, { ...rule(5, 6), id: "new_1" }])).toBe(1);
    expect(countChanges(base, [rule(1, 2, 90), { ...rule(5, 6), id: "new_1" }])).toBe(3);
  });

  it("countChanges counts a pure reorder once when ordered", () => {
    const base = [rule(1, 2), rule(3, 4)];
    expect(countChanges(base, [base[1], base[0]])).toBe(0);
    expect(countChanges(base, [base[1], base[0]], { ordered: true })).toBe(1);
  });

  it("countChanges counts changed keys of an object and nested lists", () => {
    const cfg = config();
    expect(countChanges(cfg.bookingRules, { ...cfg.bookingRules, bufferMin: 5, lateAlertMin: 15 })).toBe(2);
    const floor = selectFloor(cfg);
    const tables = floor.tables.map((t, i) => (i === 0 ? { ...t, x: t.x + 1 } : t));
    expect(countChanges(floor, { ...floor, tables })).toBe(1);
  });

  it("stableKey ignores key order", () => {
    expect(stableKey({ a: 1, b: [{ y: 1, x: 2 }] })).toBe(stableKey({ b: [{ x: 2, y: 1 }], a: 1 }));
  });
});

describe("section -> ConfigUpdateBody", () => {
  it("sends only the section's keys with complete lists and no locationId", () => {
    const cfg = config();
    const body = toConfigBody({ kind: "hours", draft: cfg.servicePeriods });
    expect(Object.keys(body)).toEqual(["servicePeriods"]);
    expect(body.servicePeriods).toHaveLength(cfg.servicePeriods.length);
    expect(body.servicePeriods?.[0]).not.toHaveProperty("locationId");
    expect(body.servicePeriods?.[0].id).toBe(cfg.servicePeriods[0].id);
  });

  it("floor sends areas (re-numbered), tables and combinations together, keeping new ids", () => {
    const cfg = config();
    const floor = selectFloor(cfg);
    const newTable: Table = { ...floor.tables[0], id: "new_tbl_1", name: "T99" };
    const body = toConfigBody({ kind: "floor", draft: { ...floor, areas: [...floor.areas].reverse(), tables: [...floor.tables, newTable] } });
    expect(Object.keys(body).sort()).toEqual(["areas", "combinations", "tables"]);
    expect(body.areas?.map((a) => a.sortOrder)).toEqual(floor.areas.map((_, i) => i + 1));
    expect(body.tables?.at(-1)?.id).toBe("new_tbl_1");
  });

  it("turn times are sent sorted by party size", () => {
    const body = toConfigBody({ kind: "turn-times", draft: [rule(3, 40), rule(1, 2)] });
    expect(body.turnTimeRules?.map((r) => r.minParty)).toEqual([1, 3]);
  });

  it("booking rules are a partial object without locationId", () => {
    const cfg = config();
    const body = toConfigBody({ kind: "booking", draft: { ...cfg.bookingRules, maxOnlinePartySize: 4 } });
    expect(body.bookingRules).not.toHaveProperty("locationId");
    expect(body.bookingRules?.maxOnlinePartySize).toBe(4);
  });

  it("payments get sortOrder from position and a new policy version when wording changed", () => {
    const cfg = config();
    const base = [...cfg.paymentRules].sort((a, b) => a.sortOrder - b.sortOrder);
    const draft: PaymentRule[] = [{ ...base[1], amountPerGuestCents: 3000 }, { ...base[0], name: "Renamed" }];
    const body = toConfigBody({ kind: "payments", draft, base });
    expect(body.paymentRules?.map((r) => r.sortOrder)).toEqual([1, 2]);
    expect(body.paymentRules?.[0].policyVersion).toBe(nextPolicyVersion(base[1].policyVersion));
    expect(body.paymentRules?.[1].policyVersion).toBe(base[0].policyVersion);
  });

  it("mergeSection + errorsFor keep only the section's validation errors", () => {
    const cfg = config();
    const merged = mergeSection(cfg, { kind: "turn-times", draft: [rule(1, 2), rule(5, 40)] });
    const errs = errorsFor(validateConfig(merged), ["turnTimeRules"]);
    expect(errs.turnTimeRules).toMatch(/gap/i);
    expect(errorsFor({ "tables[0].name": "x", tablesX: "y", "bookingRules.bufferMin": "z" }, ["tables"])).toEqual({ "tables[0].name": "x" });
  });
});

describe("turn ranges", () => {
  it("accepts a full cover", () => {
    expect(validateTurnRanges([rule(1, 2), rule(3, 4), rule(5, 40)], 12)).toEqual([]);
  });
  it("reports a gap with the missing sizes", () => {
    const issues = validateTurnRanges([rule(1, 2), rule(5, 40)], 12);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toEqual({ index: 1, message: "Gap: no turn time for parties of 3–4." });
  });
  it("reports overlaps, a missing start and a short end", () => {
    expect(validateTurnRanges([rule(1, 4), rule(3, 40)], 12)[0].message).toMatch(/Overlaps the 1–4 range at a party of 3/);
    expect(validateTurnRanges([rule(2, 40)], 12)[0].message).toMatch(/party of 1/);
    expect(validateTurnRanges([rule(1, 6)], 12)[0].message).toMatch(/seats 12, but turn times stop at 6/);
  });
  it("checks minutes in 15-minute steps and bad ranges", () => {
    expect(validateTurnRanges([rule(1, 40, 100)], 4)[0].message).toMatch(/15-minute/);
    expect(validateTurnRanges([rule(1, 40, 5)], 4)[0].message).toMatch(/between 15 min/);
    expect(validateTurnRanges([{ minParty: 3, maxParty: 2, minutes: 60 }], 4)[0].message).toMatch(/ends \(2\) before it starts \(3\)/);
    expect(validateTurnRanges([], 4)).toEqual([{ index: null, message: "Add at least one turn time." }]);
  });
  it("suggests the next range and phrases ranges", () => {
    expect(nextTurnRange([rule(1, 2, 120)])).toEqual({ minParty: 3, maxParty: 4, minutes: 150 });
    expect(nextTurnRange([])).toEqual({ minParty: 1, maxParty: 2, minutes: 120 });
    expect(partyRangeText(7, 40)).toBe("7 or more");
    expect(partyRangeText(3, 4)).toBe("3–4");
    expect(partiesPhrase(1, 1)).toBe("A party of 1");
    expect(partiesPhrase(3, 4)).toBe("Parties of 3–4");
  });
});

describe("money and numbers", () => {
  it("parses dollars to cents", () => {
    expect(parseDollars("25")).toBe(2500);
    expect(parseDollars("$25")).toBe(2500);
    expect(parseDollars("12.5")).toBe(1250);
    expect(parseDollars("12.50")).toBe(1250);
    expect(parseDollars("1,200")).toBe(120000);
    expect(parseDollars("0")).toBe(0);
    expect(parseDollars("12.")).toBe(1200);
    expect(parseDollars("")).toBeNull();
    expect(parseDollars("-5")).toBeNull();
    expect(parseDollars("1.234")).toBeNull();
    expect(parseDollars("abc")).toBeNull();
  });
  it("formats cents for the input", () => {
    expect(centsToDollarsInput(2500)).toBe("25");
    expect(centsToDollarsInput(1250)).toBe("12.50");
    expect(centsToDollarsInput(5)).toBe("0.05");
  });
  it("parses whole numbers", () => {
    expect(parseIntInput("12")).toBe(12);
    expect(parseIntInput(" 7 ")).toBe(7);
    expect(parseIntInput("")).toBeNaN();
    expect(parseIntInput("1.5")).toBeNaN();
    expect(parseOptionalInt("")).toBeNull();
    expect(parseOptionalInt("10")).toBe(10);
  });
});

describe("combinations", () => {
  it("names and suggests seats", () => {
    expect(comboName([{ name: "T5" }, { name: "T6" }])).toBe("T5 + T6");
    expect(suggestComboSeats([{ maxSeats: 4 }, { maxSeats: 4 }])).toEqual({ minSeats: 5, maxSeats: 8 });
    expect(suggestComboSeats([{ maxSeats: 2 }, { maxSeats: 4 }, { maxSeats: 2 }])).toEqual({ minSeats: 5, maxSeats: 8 });
    expect(suggestComboSeats([{ maxSeats: 30 }, { maxSeats: 30 }])).toEqual({ minSeats: 31, maxSeats: 40 });
  });
});

describe("floor helpers", () => {
  it("names the next table and finds a free spot", () => {
    expect(nextTableName([{ name: "T1" }, { name: "T2" }, { name: "t4" }])).toBe("T3");
    const spot = findFreeSpot([{ x: 0, y: 0, w: 20, h: 20 }], 9, 9);
    expect(overlappingPairs([{ id: "a", name: "A", x: 0, y: 0, w: 20, h: 20 }, { id: "b", name: "B", ...spot }])).toEqual([]);
  });
  it("detects overlaps and nudges inside the canvas", () => {
    const pairs = overlappingPairs([
      { id: "a", name: "A", x: 0, y: 0, w: 10, h: 10 },
      { id: "b", name: "B", x: 5, y: 5, w: 10, h: 10 },
      { id: "c", name: "C", x: 50, y: 50, w: 5, h: 5 },
    ]);
    expect(pairs.map(([a, b]) => `${a.name}${b.name}`)).toEqual(["AB"]);
    expect(nudgeRect({ x: 0, y: 0, w: 10, h: 10 }, -5, 3)).toEqual({ x: 0, y: 3, w: 10, h: 10 });
    expect(nudgeRect({ x: 88, y: 0, w: 10, h: 10 }, 5, 0).x).toBe(90);
  });
  it("totals active seats and the largest seatable party", () => {
    const floor = selectFloor(config());
    const totals = floorTotals(floor);
    expect(totals.seats).toBe(floor.tables.filter((t) => t.active).reduce((s, t) => s + t.maxSeats, 0));
    expect(largestSeatable(floor)).toBeGreaterThanOrEqual(Math.max(...floor.tables.map((t) => t.maxSeats)));
  });
  it("moves list items", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
});

describe("payments, weekdays, time zones, ids", () => {
  it("detects wording changes and bumps versions", () => {
    const a = { kind: "card_hold" as const, amountPerGuestCents: 2500, cancelWindowHours: 24 };
    expect(wordingChanged(a, { ...a })).toBe(false);
    expect(wordingChanged(a, { ...a, cancelWindowHours: 48 })).toBe(true);
    expect(nextPolicyVersion("hold-v1")).toBe("hold-v2");
    expect(nextPolicyVersion("deposit-v12")).toBe("deposit-v13");
    expect(nextPolicyVersion("custom")).toBe("custom-v2");
  });
  it("toggles weekdays in Monday-first order", () => {
    expect(toggleWeekday([0, 6], 1)).toEqual([1, 6, 0]);
    expect(toggleWeekday([1, 6, 0], 6)).toEqual([1, 0]);
  });
  it("orders time zones with US zones first and filters", () => {
    const all = ["Europe/London", "America/New_York", "Asia/Tokyo", "America/Chicago"];
    const all1 = timeZoneOptions(all, "", "America/New_York");
    expect(all1.common[0]).toBe("America/New_York");
    expect(all1.other).toEqual(["Asia/Tokyo", "Europe/London"]);
    const filtered = timeZoneOptions(all, "lon", "America/Chicago");
    expect(filtered.common).toEqual(["America/Chicago"]);
    expect(filtered.other).toEqual(["Europe/London"]);
    expect(timeZoneOptions(all, "los angeles", "x").common).toEqual(["America/Los_Angeles"]);
    expect(timeZoneLabel("America/Los_Angeles")).toBe("Los Angeles (America)");
  });
  it("makes DOM ids from error keys and knows its sections", () => {
    expect(fieldId("tables[2].maxSeats")).toBe("f-tables-2-maxSeats");
    expect(sectionInfo("payments")?.title).toBe("Payments");
    expect(sectionInfo("nope")).toBeNull();
  });
});
