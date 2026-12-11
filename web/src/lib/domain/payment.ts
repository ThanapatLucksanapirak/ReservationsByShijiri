/**
 * Payment policy (MOCK). Rule matching, consent wording, cancellation outcome.
 * PURE. No real payments anywhere in Phase 1.
 */
import { MINUTE_MS, ms, weekdayOf } from "./time";
import type {
  CancellationOutcome,
  ISODateTime,
  LocalDate,
  Location,
  MockPayment,
  PaymentRule,
} from "./types";

export const TEST_CARD_LABEL = "Test card •••• 1111";

/** "$25" or "$12.50" */
export function formatMoney(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100);
  const rest = abs % 100;
  const whole = dollars.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rest === 0 ? `${sign}$${whole}` : `${sign}$${whole}.${String(rest).padStart(2, "0")}`;
}

/** First ACTIVE rule (by sortOrder) whose party range and weekdays match. */
export function matchPaymentRule(
  rules: readonly PaymentRule[],
  partySize: number,
  date: LocalDate,
): PaymentRule | null {
  const weekday = weekdayOf(date);
  const sorted = [...rules].filter((r) => r.active).sort((a, b) => a.sortOrder - b.sortOrder);
  for (const r of sorted) {
    if (partySize < r.minParty) continue;
    if (r.maxParty !== null && partySize > r.maxParty) continue;
    if (r.weekdays && !r.weekdays.includes(weekday)) continue;
    return r;
  }
  return null;
}

function hoursText(hours: number): string {
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/**
 * The exact consent wording shown to the guest and stored with the booking
 * (PLAN.md section 4). Returns null when nothing is required.
 */
export function policyText(rule: PaymentRule | null, location?: Pick<Location, "name"> | null): string | null {
  void location;
  if (!rule || rule.kind === "none") return null;
  const amount = formatMoney(rule.amountPerGuestCents);
  if (rule.kind === "card_hold") {
    return (
      `To hold your table we securely save your card with Square. You will not be charged today. ` +
      `If you cancel less than ${hoursText(rule.cancelWindowHours)} before your reservation, or don't arrive, ` +
      `we will charge ${amount} per guest.`
    );
  }
  return (
    `A deposit of ${amount} per guest is charged today and applied to your bill. ` +
    `Cancel at least ${hoursText(rule.cancelWindowHours)} ahead for a full refund; ` +
    `later cancellations and no-shows forfeit the deposit.`
  );
}

export const POLICY_CHECKBOX_LABEL = "I agree to the cancellation and no-show policy.";

export function emptyPayment(): MockPayment {
  return {
    kind: "none",
    status: "none",
    amountCents: 0,
    cardLabel: null,
    mockRef: null,
    amountPerGuestCents: 0,
    cancelWindowHours: 0,
    feePending: false,
  };
}

/** The mock payment created when a guest taps "Use test card". */
export function initialPayment(rule: PaymentRule | null, partySize: number, mockRef: string): MockPayment {
  if (!rule || rule.kind === "none") return emptyPayment();
  return {
    kind: rule.kind,
    status: rule.kind === "deposit" ? "deposit_paid" : "card_saved",
    amountCents: rule.amountPerGuestCents * partySize,
    cardLabel: TEST_CARD_LABEL,
    mockRef,
    amountPerGuestCents: rule.amountPerGuestCents,
    cancelWindowHours: rule.cancelWindowHours,
    feePending: false,
  };
}

/** Last instant at which cancelling is free; null when nothing is at stake. */
export function freeCancelUntil(payment: MockPayment, startsAt: ISODateTime): ISODateTime | null {
  if (payment.kind === "none") return null;
  return new Date(ms(startsAt) - payment.cancelWindowHours * 60 * MINUTE_MS).toISOString();
}

export function isInsideCancelWindow(payment: MockPayment, startsAt: ISODateTime, now: ISODateTime): boolean {
  if (payment.kind === "none") return false;
  return ms(now) > ms(startsAt) - payment.cancelWindowHours * 60 * MINUTE_MS;
}

export type CancelActor = "guest" | "staff" | "system";

/**
 * What happens to the mock payment on a cancellation or no-show.
 * - Outside the window: card released / deposit refunded.
 * - Inside the window or no-show:
 *     staff with chargeFee = true  -> fee_charged / forfeited
 *     staff with chargeFee = false -> released / refunded (waived)
 *     guest                        -> nothing moves yet; feePending = true so a
 *                                     manager charges or waives it.
 */
export function cancellationOutcome(
  payment: MockPayment,
  startsAt: ISODateTime,
  now: ISODateTime,
  opts: { actor: CancelActor; chargeFee?: boolean; noShow?: boolean },
): { payment: MockPayment; outcome: CancellationOutcome } {
  const amount = formatMoney(payment.amountCents);
  if (payment.kind === "none" || !["card_saved", "deposit_paid"].includes(payment.status)) {
    return {
      payment: { ...payment, feePending: false },
      outcome: {
        insideWindow: false,
        paymentStatus: payment.status,
        feeCents: 0,
        refundCents: 0,
        feePending: false,
        message: "No payment was taken. Nothing is charged.",
      },
    };
  }
  const inside = opts.noShow ? true : isInsideCancelWindow(payment, startsAt, now);
  const isDeposit = payment.kind === "deposit";

  if (!inside || (opts.actor !== "guest" && !opts.chargeFee)) {
    const status = isDeposit ? "refunded" : "released";
    return {
      payment: { ...payment, status, feePending: false },
      outcome: {
        insideWindow: inside,
        paymentStatus: status,
        feeCents: 0,
        refundCents: isDeposit ? payment.amountCents : 0,
        feePending: false,
        message: isDeposit
          ? `Your ${amount} deposit is refunded (mock).`
          : "Your saved card is released. Nothing is charged (mock).",
      },
    };
  }
  if (opts.actor === "guest") {
    return {
      payment: { ...payment, feePending: true },
      outcome: {
        insideWindow: true,
        paymentStatus: payment.status,
        feeCents: payment.amountCents,
        refundCents: 0,
        feePending: true,
        message: isDeposit
          ? `This is inside the ${hoursText(payment.cancelWindowHours)} window, so the ${amount} deposit is not refunded automatically. The restaurant will review it (mock).`
          : `This is inside the ${hoursText(payment.cancelWindowHours)} window, so a fee of ${amount} may be charged. The restaurant will review it (mock).`,
      },
    };
  }
  const status = isDeposit ? "forfeited" : "fee_charged";
  return {
    payment: { ...payment, status, feePending: false },
    outcome: {
      insideWindow: true,
      paymentStatus: status,
      feeCents: payment.amountCents,
      refundCents: 0,
      feePending: false,
      message: isDeposit ? `The ${amount} deposit is kept (mock).` : `A fee of ${amount} is charged to the saved card (mock).`,
    },
  };
}

/** Put the payment back to how it was at booking (undo of cancel / no-show). */
export function restorePayment(payment: MockPayment): MockPayment {
  if (payment.kind === "none") return payment;
  return { ...payment, status: payment.kind === "deposit" ? "deposit_paid" : "card_saved", feePending: false };
}
