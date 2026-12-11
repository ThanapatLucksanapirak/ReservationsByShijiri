import { describe, expect, it } from "vitest";
import { makeConfig } from "@/lib/server/testkit";
import {
  normalizePhone,
  validateConfig,
  validateEmail,
  validateGuestInput,
  validateName,
  validateOccasion,
  validatePartySize,
  validatePhone,
  validateText,
} from "./validation";

describe("field validators", () => {
  it("normalises US phone numbers and rejects junk", () => {
    expect(normalizePhone("(555) 010-0142")).toBe("+15550100142");
    expect(normalizePhone("555.010.0142")).toBe("+15550100142");
    expect(normalizePhone("1 555 010 0142")).toBe("+15550100142");
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
    expect(normalizePhone("555-0142")).toBeNull();
    expect(normalizePhone("call me")).toBeNull();
    expect(normalizePhone(5550100142)).toBeNull();
    expect(validatePhone("")).toBe("Enter a phone number.");
    expect(validatePhone("123")).toMatch(/valid phone/);
    expect(validatePhone("(555) 010-0142")).toBeNull();
  });

  it("validates email, names, party size, text and occasion", () => {
    expect(validateEmail("a@example.com")).toBeNull();
    expect(validateEmail("")).toBeNull();
    expect(validateEmail("", true)).toBe("Enter an email address.");
    expect(validateEmail("not-an-email")).toMatch(/valid email/);
    expect(validateEmail("a@b")).toMatch(/valid email/);
    expect(validateName("  ", "first name")).toBe("Enter a first name.");
    expect(validateName("x".repeat(61), "first name")).toMatch(/under 60/);
    expect(validatePartySize(2, 1, 8)).toBeNull();
    expect(validatePartySize(0, 1, 8)).toMatch(/at least 1/);
    expect(validatePartySize(9, 1, 8)).toMatch(/8 or fewer/);
    expect(validatePartySize(2.5)).toMatch(/whole number/);
    expect(validatePartySize("2")).toMatch(/whole number/);
    expect(validateText("x".repeat(501), "Notes")).toMatch(/under 500/);
    expect(validateOccasion("birthday")).toBeNull();
    expect(validateOccasion("wedding")).toMatch(/occasion/);
  });

  it("returns guest errors keyed by field", () => {
    expect(validateGuestInput({ firstName: "Ava", lastName: "Martin", phone: "(555) 010-0101", email: "ava@example.com" })).toEqual({});
    const e = validateGuestInput({ firstName: "", lastName: "", phone: "12", email: "x" });
    expect(Object.keys(e).sort()).toEqual(["guest.email", "guest.firstName", "guest.lastName", "guest.phone"]);
    expect(validateGuestInput({ firstName: "Walk", phone: "(555) 010-0101" }, { requireLastName: false })).toEqual({});
    expect(validateGuestInput(null)["guest.firstName"]).toBeDefined();
  });
});

describe("validateConfig", () => {
  it("accepts the default config", () => {
    expect(validateConfig(makeConfig())).toEqual({});
  });

  it("combination members must exist", () => {
    const cfg = makeConfig((c) => {
      c.tables = c.tables.filter((t) => t.name !== "T2");
    });
    const e = validateConfig(cfg);
    expect(e["combinations[0].tableIds"]).toMatch(/no longer exists/);
  });

  it("a combination needs two distinct tables", () => {
    const cfg = makeConfig((c) => {
      c.combinations[0].tableIds = [c.tables[0].id];
      c.combinations[1].tableIds = [c.tables[8].id, c.tables[8].id];
    });
    const e = validateConfig(cfg);
    expect(e["combinations[0].tableIds"]).toMatch(/at least two/);
    expect(e["combinations[1].tableIds"]).toMatch(/twice/);
  });

  it("turn rules must cover 1..N without gaps or overlaps", () => {
    const gap = makeConfig((c) => {
      c.turnTimeRules = c.turnTimeRules.filter((r) => r.minParty !== 3);
    });
    expect(validateConfig(gap).turnTimeRules).toMatch(/gap: no rule for a party of 3/);
    const overlap = makeConfig((c) => {
      c.turnTimeRules[1].minParty = 2;
    });
    expect(validateConfig(overlap).turnTimeRules).toMatch(/overlap at a party of 2/);
    const short = makeConfig((c) => {
      c.turnTimeRules = c.turnTimeRules.slice(0, 2);
    });
    expect(validateConfig(short).turnTimeRules).toMatch(/stop at 4 guests but tables seat up to 12/);
    const noStart = makeConfig((c) => {
      c.turnTimeRules[0].minParty = 2;
    });
    expect(validateConfig(noStart).turnTimeRules).toMatch(/start at a party of 1/);
    const none = makeConfig((c) => {
      c.turnTimeRules = [];
    });
    expect(validateConfig(none).turnTimeRules).toBeDefined();
  });

  it("last seating must be within hours and after first seating", () => {
    const late = makeConfig((c) => {
      c.servicePeriods[0].lastSeating = "23:30";
    });
    expect(validateConfig(late)["servicePeriods[0].lastSeating"]).toMatch(/within opening hours/);
    const early = makeConfig((c) => {
      c.servicePeriods[0].lastSeating = "16:00";
    });
    expect(validateConfig(early)["servicePeriods[0].lastSeating"]).toMatch(/before first seating/);
    const closed = makeConfig((c) => {
      c.servicePeriods[0].closesAt = "16:00";
    });
    expect(validateConfig(closed)["servicePeriods[0].closesAt"]).toMatch(/after opening/);
    const bad = makeConfig((c) => {
      c.servicePeriods[0].opensAt = "5pm";
    });
    expect(validateConfig(bad)["servicePeriods[0].opensAt"]).toMatch(/17:00/);
  });

  it("checks tables, booking rules, payment rules and the time zone", () => {
    const cfg = makeConfig((c) => {
      c.tables[0].minSeats = 5; // > max 2
      c.tables[1].name = "T1"; // duplicate
      c.tables[2].areaId = "area_gone";
      c.bookingRules.maxOnlinePartySize = 0;
      c.bookingRules.bufferMin = -5;
      c.paymentRules[0].amountPerGuestCents = 0;
      c.paymentRules[1].maxParty = 0;
      c.servicePeriods[0].slotIntervalMin = 1;
      c.location = { ...c.location, timeZone: "Nowhere/Land" };
    });
    const e = validateConfig(cfg);
    expect(e["tables[0].minSeats"]).toBeDefined();
    expect(e["tables[1].name"]).toMatch(/used twice/);
    expect(e["tables[2].areaId"]).toBeDefined();
    expect(e["bookingRules.maxOnlinePartySize"]).toBeDefined();
    expect(e["bookingRules.bufferMin"]).toBeDefined();
    expect(e["paymentRules[0].amountPerGuestCents"]).toBeDefined();
    expect(e["paymentRules[1].maxParty"]).toBeDefined();
    expect(e["servicePeriods[0].slotIntervalMin"]).toBeDefined();
    expect(e["location.timeZone"]).toBeDefined();
  });
});
