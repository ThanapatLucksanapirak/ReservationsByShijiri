import { describe, expect, it } from "vitest";
import { at, makeConfig } from "@/lib/server/testkit";
import {
  cancellationOutcome,
  emptyPayment,
  formatMoney,
  freeCancelUntil,
  initialPayment,
  isInsideCancelWindow,
  matchPaymentRule,
  policyText,
  restorePayment,
} from "./payment";
import { addMinutes } from "./time";

const cfg = makeConfig();
const rules = cfg.paymentRules;
const deposit = rules.find((r) => r.kind === "deposit")!;
const hold = rules.find((r) => r.kind === "card_hold")!;
const FRIDAY = "2026-12-11";

describe("matchPaymentRule", () => {
  it("deposit for 6+, card hold for 1-5 (first match by sortOrder)", () => {
    expect(matchPaymentRule(rules, 1, FRIDAY)?.id).toBe(hold.id);
    expect(matchPaymentRule(rules, 5, FRIDAY)?.id).toBe(hold.id);
    expect(matchPaymentRule(rules, 6, FRIDAY)?.id).toBe(deposit.id);
    expect(matchPaymentRule(rules, 12, FRIDAY)?.id).toBe(deposit.id);
  });
  it("skips inactive rules and respects weekdays", () => {
    expect(matchPaymentRule([{ ...deposit, active: false }, hold], 8, FRIDAY)).toBeNull();
    const weekendOnly = { ...hold, weekdays: [6, 0] as (0 | 6)[] };
    expect(matchPaymentRule([weekendOnly], 2, FRIDAY)).toBeNull();
    expect(matchPaymentRule([weekendOnly], 2, "2026-12-12")?.id).toBe(hold.id);
  });
  it("sortOrder decides when two rules match", () => {
    const all = { ...hold, id: "pay_all", minParty: 1, maxParty: null, sortOrder: 0 };
    expect(matchPaymentRule([deposit, all], 8, FRIDAY)?.id).toBe("pay_all");
    expect(matchPaymentRule([], 2, FRIDAY)).toBeNull();
  });
});

describe("policyText", () => {
  it("card hold wording with amounts and hours filled in (PLAN section 4)", () => {
    expect(policyText(hold, cfg.location)).toBe(
      "To hold your table we securely save your card with Square. You will not be charged today. " +
        "If you cancel less than 24 hours before your reservation, or don't arrive, we will charge $25 per guest.",
    );
  });
  it("deposit wording", () => {
    expect(policyText(deposit, cfg.location)).toBe(
      "A deposit of $20 per guest is charged today and applied to your bill. " +
        "Cancel at least 48 hours ahead for a full refund; later cancellations and no-shows forfeit the deposit.",
    );
  });
  it("follows rule edits and returns null when nothing is required", () => {
    expect(policyText({ ...hold, amountPerGuestCents: 1250, cancelWindowHours: 1 })).toContain("less than 1 hour before");
    expect(policyText({ ...hold, amountPerGuestCents: 1250 })).toContain("$12.50 per guest");
    expect(policyText(null)).toBeNull();
    expect(policyText({ ...hold, kind: "none" })).toBeNull();
  });
});

describe("money and initial payment", () => {
  it("formats cents", () => {
    expect(formatMoney(2500)).toBe("$25");
    expect(formatMoney(1250)).toBe("$12.50");
    expect(formatMoney(120000)).toBe("$1,200");
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(-500)).toBe("-$5");
  });
  it("card hold saves a mock card; deposit is paid per guest; never real card data", () => {
    const h = initialPayment(hold, 2, "MOCK-SQ-1");
    expect(h).toMatchObject({ kind: "card_hold", status: "card_saved", amountCents: 5000, cardLabel: "Test card •••• 1111", cancelWindowHours: 24 });
    const d = initialPayment(deposit, 6, "MOCK-SQ-2");
    expect(d).toMatchObject({ kind: "deposit", status: "deposit_paid", amountCents: 12000, mockRef: "MOCK-SQ-2" });
    expect(initialPayment(null, 4, "x")).toEqual(emptyPayment());
    expect(JSON.stringify(h)).not.toMatch(/\d{12,}/);
  });
});

describe("cancellation outcome", () => {
  const startsAt = at("19:00", "2026-12-15");
  const holdPayment = initialPayment(hold, 2, "MOCK");
  const depositPayment = initialPayment(deposit, 6, "MOCK");

  it("knows the free-cancel deadline", () => {
    expect(freeCancelUntil(holdPayment, startsAt)).toBe(addMinutes(startsAt, -24 * 60));
    expect(freeCancelUntil(emptyPayment(), startsAt)).toBeNull();
    expect(isInsideCancelWindow(holdPayment, startsAt, addMinutes(startsAt, -25 * 60))).toBe(false);
    expect(isInsideCancelWindow(holdPayment, startsAt, addMinutes(startsAt, -23 * 60))).toBe(true);
    expect(isInsideCancelWindow(depositPayment, startsAt, addMinutes(startsAt, -47 * 60))).toBe(true);
  });

  it("outside the window: card released, deposit refunded", () => {
    const early = addMinutes(startsAt, -72 * 60);
    expect(cancellationOutcome(holdPayment, startsAt, early, { actor: "guest" }).outcome).toMatchObject({
      insideWindow: false, paymentStatus: "released", feeCents: 0, feePending: false,
    });
    const d = cancellationOutcome(depositPayment, startsAt, early, { actor: "guest" });
    expect(d.payment.status).toBe("refunded");
    expect(d.outcome).toMatchObject({ refundCents: 12000, feeCents: 0 });
  });

  it("guest inside the window: nothing moves, a fee is pending staff review", () => {
    const late = addMinutes(startsAt, -60);
    const { payment, outcome } = cancellationOutcome(holdPayment, startsAt, late, { actor: "guest" });
    expect(payment).toMatchObject({ status: "card_saved", feePending: true });
    expect(outcome).toMatchObject({ insideWindow: true, feePending: true, feeCents: 5000, paymentStatus: "card_saved" });
  });

  it("staff inside the window: fee only with the chargeFee flag", () => {
    const late = addMinutes(startsAt, -60);
    expect(cancellationOutcome(holdPayment, startsAt, late, { actor: "staff" }).payment.status).toBe("released");
    expect(cancellationOutcome(holdPayment, startsAt, late, { actor: "staff", chargeFee: true }).outcome).toMatchObject({
      paymentStatus: "fee_charged", feeCents: 5000,
    });
    expect(cancellationOutcome(depositPayment, startsAt, late, { actor: "staff", chargeFee: true }).payment.status).toBe("forfeited");
    expect(cancellationOutcome(depositPayment, startsAt, late, { actor: "staff" }).payment.status).toBe("refunded");
  });

  it("a no-show is always inside the window; chargeFee far ahead of time does nothing", () => {
    const early = addMinutes(startsAt, -72 * 60);
    expect(cancellationOutcome(holdPayment, startsAt, early, { actor: "staff", chargeFee: true, noShow: true }).payment.status).toBe("fee_charged");
    expect(cancellationOutcome(holdPayment, startsAt, early, { actor: "staff", chargeFee: true }).payment.status).toBe("released");
  });

  it("no payment: nothing to do; restorePayment undoes an outcome", () => {
    expect(cancellationOutcome(emptyPayment(), startsAt, startsAt, { actor: "staff", chargeFee: true }).outcome.feeCents).toBe(0);
    expect(restorePayment({ ...holdPayment, status: "fee_charged" }).status).toBe("card_saved");
    expect(restorePayment({ ...depositPayment, status: "refunded", feePending: true })).toMatchObject({ status: "deposit_paid", feePending: false });
  });
});
