import { beforeEach, describe, expect, it } from "vitest";
import * as cmd from "./commands";
import { publicAvailability, toPublicWaitlistStatus } from "./queries";
import { getConfig, type Store } from "./store";
import { makeStore } from "./testkit";

/** Cross-agent requests honoured at Checkpoint 2. */
const LOC = "loc_demo";
let s: Store;
beforeEach(() => {
  s = makeStore();
});

describe("checkpoint 2 additions", () => {
  it("slots carry the service period name", () => {
    const slots = publicAvailability(s, { locationId: LOC, date: "2026-12-15", partySize: 2 }).slots;
    expect(slots.length).toBeGreaterThan(0);
    const names = new Set(getConfig(s, LOC).servicePeriods.map((p) => p.name));
    for (const slot of slots) expect(names.has(slot.servicePeriodName)).toBe(true);
  });

  it("public waitlist status says whether we can text, never the number", () => {
    const withSms = cmd.addToWaitlist(s, { locationId: LOC, name: "A", phone: "(555) 010-4001", partySize: 2, smsConsent: true });
    const noConsent = cmd.addToWaitlist(s, { locationId: LOC, name: "B", phone: "(555) 010-4002", partySize: 2, smsConsent: false });
    const noPhone = cmd.addToWaitlist(s, { locationId: LOC, name: "C", partySize: 2, smsConsent: false });
    expect(toPublicWaitlistStatus(s, withSms).hasPhone).toBe(true);
    expect(toPublicWaitlistStatus(s, noConsent).hasPhone).toBe(false);
    expect(toPublicWaitlistStatus(s, noPhone).hasPhone).toBe(false);
    expect(JSON.stringify(toPublicWaitlistStatus(s, withSms))).not.toContain("5550104001");
  });

  it("saving a payment rule with new wording bumps the policy version when the client did not", () => {
    const rules = getConfig(s, LOC).paymentRules;
    const first = rules[0];
    const next = cmd.saveConfig(s, LOC, {
      paymentRules: rules.map((r) => (r.id === first.id ? { ...r, amountPerGuestCents: r.amountPerGuestCents + 500 } : r)),
    });
    const saved = next.paymentRules.find((r) => r.id === first.id)!;
    expect(saved.policyVersion).not.toBe(first.policyVersion);
    expect(saved.policyVersion).toMatch(/-v\d+$/);
    // Unchanged wording keeps its version.
    const again = cmd.saveConfig(s, LOC, { paymentRules: next.paymentRules });
    expect(again.paymentRules.find((r) => r.id === first.id)!.policyVersion).toBe(saved.policyVersion);
  });

  it("the audit line for a clock jump shows local time, not raw ISO", () => {
    cmd.setDemoClock(s, { setTo: "2026-12-12T00:00:00.000Z" });
    const line = s.audit.at(-1)!.summary;
    expect(line).toContain("7:00 PM");
    expect(line).not.toContain("T00:00");
  });
});
