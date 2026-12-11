/**
 * Guest-facing wording helpers for the booking flow and manage page. PURE.
 * All dates are LOCATION-zone calendar dates; never derived from the browser clock.
 */
import { formatDateLong, formatMoney, formatParty, formatTime } from "@/lib/client/format";
import { addDays, localDateOf, timeToMinutes, weekdayOf } from "@/lib/domain/time";
import type {
  LocalDate,
  MockPayment,
  PaymentKind,
  PublicHours,
  SlotOption,
  SlotReason,
} from "@/lib/domain/types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Friday, December 12" (no year). */
export function dayLong(date: LocalDate): string {
  return formatDateLong(date).replace(/, \d{4}$/, "");
}

/** "Friday" */
export function weekdayLong(date: LocalDate): string {
  return WEEKDAYS[weekdayOf(date)];
}

/** "Friday, December 12 at 7:30 PM" for an instant in a zone. */
export function dateTimeLong(iso: string, tz: string): string {
  return `${dayLong(localDateOf(iso, tz))} at ${formatTime(iso, tz)}`;
}

/** 120 -> "2 hours", 150 -> "2½ hours", 60 -> "1 hour", 105 -> "1 hour 45 minutes" */
export function formatTurn(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (r === 0) return `${h} ${h === 1 ? "hour" : "hours"}`;
  if (r === 30) return h === 0 ? "30 minutes" : `${h}½ hours`;
  if (h === 0) return `${r} minutes`;
  return `${h} ${h === 1 ? "hour" : "hours"} ${r} minutes`;
}

/** Short visible word for an unavailable time (never colour alone). */
export const SLOT_REASON_SHORT: Record<Exclude<SlotReason, null>, string> = {
  past: "Passed",
  cutoff: "Too soon",
  pacing: "Full",
  no_table: "Full",
  outside_window: "Not open yet",
  closed: "Closed",
};

/** Longer accessible reason, e.g. "unavailable, fully booked". */
export const SLOT_REASON_LONG: Record<Exclude<SlotReason, null>, string> = {
  past: "this time has passed",
  cutoff: "too close to book online, please call",
  pacing: "fully booked",
  no_table: "fully booked",
  outside_window: "not open for booking yet",
  closed: "closed",
};

export function slotReasonShort(reason: SlotReason): string {
  return reason ? SLOT_REASON_SHORT[reason] : "";
}

export interface SlotGroup {
  key: string;
  label: string;
  slots: SlotOption[];
}

/**
 * Group slots by service period. The public hours carry names but not ids, so
 * the label comes from the hours entry whose seating window holds the slot.
 */
export function groupSlotsByPeriod(slots: SlotOption[], hours: PublicHours[], date: LocalDate): SlotGroup[] {
  const wd = weekdayOf(date);
  const groups = new Map<string, SlotGroup>();
  for (const s of slots) {
    let label = "Times";
    if (s.servicePeriodName) {
      label = s.servicePeriodName.replace(/^Weekend\s+/i, "");
    } else {
      const t = timeToMinutes(s.localTime);
      const h = hours.find(
        (x) => x.weekdays.includes(wd) && t >= timeToMinutes(x.firstSeating) && t <= timeToMinutes(x.lastSeating),
      );
      if (h) label = h.name.replace(/^Weekend\s+/i, "");
    }
    const g = groups.get(s.servicePeriodId) ?? { key: s.servicePeriodId, label, slots: [] };
    g.slots.push(s);
    groups.set(s.servicePeriodId, g);
  }
  return [...groups.values()].sort((a, b) => a.slots[0].startsAt.localeCompare(b.slots[0].startsAt));
}

/** Calendar dates for the date strip: today .. min(today + count - 1, last). */
export function stripDates(today: LocalDate, lastBookable: LocalDate, count = 14): LocalDate[] {
  const out: LocalDate[] = [];
  for (let i = 0; i < count; i++) {
    const d = addDays(today, i);
    if (d > lastBookable) break;
    out.push(d);
  }
  return out;
}

/** True when no service period runs on that weekday. */
export function isClosedDay(date: LocalDate, hours: PublicHours[]): boolean {
  const wd = weekdayOf(date);
  return !hours.some((h) => h.weekdays.includes(wd));
}

/** "America/New_York" -> "New York" */
export function zoneCity(tz: string): string {
  const last = tz.split("/").pop() ?? tz;
  return last.replace(/_/g, " ");
}

/**
 * Confirmation headline: "Your table is set for Friday, Aiko." The day part
 * comes from confirmationDay ("tonight" reads "Your table is set for tonight").
 * Without a day it falls back to "Your table is set, Aiko."
 */
export function confirmationHeadline(firstName: string, day?: string | null): string {
  const name = firstName.trim();
  const head = day ? `Your table is set for ${day}` : "Your table is set";
  return name ? `${head}, ${name}.` : `${head}.`;
}

/**
 * Sell-out note under the time chips when only a few times are left.
 * 1 -> "1 time left today" / "1 time left on Saturday"; 2-3 -> "A few times remain today".
 */
export function sellOutNote(available: number, date: LocalDate, today: LocalDate | null): string | null {
  if (available < 1 || available > 3) return null;
  const when = date === today ? "today" : `on ${weekdayLong(date)}`;
  return available === 1 ? `1 time left ${when}` : `A few times remain ${when}`;
}

/** Confirmation headline day part: "tonight" / "tomorrow" / "Friday" / "Friday, December 19". */
export function confirmationDay(date: LocalDate, today: LocalDate | null): string {
  if (today) {
    if (date === today) return "tonight";
    if (date === addDays(today, 1)) return "tomorrow";
    if (date > addDays(today, 6)) return dayLong(date);
  }
  return weekdayLong(date);
}

export interface PolicyCopy {
  heading: string;
  totalLine: string;
  deadlineLine: string;
  buttonLabel: string;
  pendingLabel: string;
  chargeNote: string | null;
  cardMissing: string;
}

/**
 * Lines the page adds next to the verbatim policyText: party total and the
 * free-cancellation deadline (startsAt - cancelWindowHours, location zone).
 */
export function policyCopy(args: {
  kind: PaymentKind;
  amountPerGuestCents: number;
  cancelWindowHours: number;
  partySize: number;
  startsAt: string;
  timeZone: string;
  now: Date | null;
}): PolicyCopy {
  const { kind, amountPerGuestCents, cancelWindowHours, partySize, startsAt, timeZone, now } = args;
  const total = formatMoney(amountPerGuestCents * partySize);
  const per = formatMoney(amountPerGuestCents);
  const party = formatParty(partySize);
  const deadline = new Date(Date.parse(startsAt) - cancelWindowHours * 3_600_000);
  const insideWindow = now !== null && now.getTime() >= deadline.getTime();
  const hours = `${cancelWindowHours} ${cancelWindowHours === 1 ? "hour" : "hours"}`;
  const deadlineText = dateTimeLong(deadline.toISOString(), timeZone);
  if (kind === "deposit") {
    return {
      heading: "Your deposit",
      totalLine: `Deposit for your party: ${total} (${per} per guest, ${party}), applied to your bill.`,
      deadlineLine: insideWindow
        ? `This reservation is within ${hours}, so the deposit is non-refundable.`
        : `Full refund available until ${deadlineText}.`,
      buttonLabel: `Pay ${total} and reserve`,
      pendingLabel: "Paying and reserving…",
      chargeNote: `You'll be charged ${total} now. (Demo: nothing is really charged.)`,
      cardMissing: "Add a card to pay the deposit.",
    };
  }
  return {
    heading: kind === "card_hold" ? "Holding your table" : "Cancellation",
    totalLine:
      kind === "card_hold"
        ? `If the fee applies, it would be ${total} for ${party} (${per} per guest). You won't be charged today.`
        : "",
    deadlineLine: insideWindow
      ? `This reservation is within ${hours}, so the policy applies from the moment you book.`
      : `You can change or cancel free of charge until ${deadlineText}.`,
    buttonLabel: "Reserve table",
    pendingLabel: "Reserving…",
    chargeNote: null,
    cardMissing: "Add a card to hold your table.",
  };
}

/** One line for the payment row of a reservation. */
export function paymentSummary(p: MockPayment): string | null {
  if (p.kind === "none") return null;
  switch (p.status) {
    case "card_saved":
      return `Card held with Square (test) · Not charged`;
    case "deposit_paid":
      return `Deposit paid (test) · ${formatMoney(p.amountCents)} applied to your bill`;
    case "released":
      return "Card hold released · Nothing charged";
    case "refunded":
      return `Deposit of ${formatMoney(p.amountCents)} refunded (test)`;
    case "fee_charged":
      return `Late-cancellation fee charged (test): ${formatMoney(p.amountCents)}`;
    case "forfeited":
      return `Deposit of ${formatMoney(p.amountCents)} kept under the policy (test)`;
    default:
      return null;
  }
}

/** Footnote reminder of the free-cancel deadline, or null. */
export function freeCancelReminder(
  p: MockPayment,
  freeCancelUntil: string | null,
  tz: string,
  /** Pass the reservation's canCancelFree: once the window has closed the line says so instead of naming a past date. */
  stillFree = true,
  /** When the booking was made after the window had already closed, say so plainly instead of naming a past date. */
  createdAt?: string | null,
): string | null {
  if (p.kind === "none" || !freeCancelUntil) return null;
  const when = dateTimeLong(freeCancelUntil, tz);
  const bookedInside = !!createdAt && Date.parse(createdAt) >= Date.parse(freeCancelUntil);
  if (!stillFree && bookedInside && p.amountPerGuestCents > 0) {
    const fee = formatMoney(p.amountPerGuestCents);
    const hrs = `${p.cancelWindowHours} ${p.cancelWindowHours === 1 ? "hour" : "hours"}`;
    return p.kind === "deposit"
      ? `This booking is inside ${hrs}, so the ${fee} per guest deposit is kept if you cancel or don't arrive.`
      : `This booking is inside ${hrs}, so the ${fee} per guest fee applies if you cancel or don't arrive.`;
  }
  if (!stillFree) return p.kind === "deposit" ? `Full refund ended ${when}.` : `Free cancellation ended ${when}.`;
  return p.kind === "deposit" ? `Full refund until ${when}.` : `Free cancellation until ${when}.`;
}

/**
 * Step 1 (G6): the cancellation terms beside the chosen time, before the guest
 * types anything. "Free to cancel until Thursday at 7:00 PM" or, when the time
 * is already inside the window, "Inside 24 hours: $25 per guest if you cancel or don't arrive".
 * Null when the time carries no payment rule.
 */
export function cancelWindowNote(args: {
  rule: { kind: PaymentKind; amountPerGuestCents: number; cancelWindowHours: number } | null;
  startsAt: string;
  timeZone: string;
  nowMs: number | null;
}): string | null {
  const { rule, startsAt, timeZone, nowMs } = args;
  if (!rule || rule.kind === "none") return null;
  const deadlineMs = Date.parse(startsAt) - rule.cancelWindowHours * 3_600_000;
  const fee = formatMoney(rule.amountPerGuestCents);
  const hrs = `${rule.cancelWindowHours} ${rule.cancelWindowHours === 1 ? "hour" : "hours"}`;
  if (nowMs !== null && nowMs >= deadlineMs) {
    return rule.kind === "deposit"
      ? `Inside ${hrs}: the ${fee} per guest deposit is not refundable`
      : `Inside ${hrs}: ${fee} per guest if you cancel or don't arrive`;
  }
  const when = dateTimeLong(new Date(deadlineMs).toISOString(), timeZone);
  return rule.kind === "deposit" ? `Full refund until ${when}` : `Free to cancel until ${when}`;
}
