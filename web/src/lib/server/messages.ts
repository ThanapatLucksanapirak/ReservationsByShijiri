/**
 * MOCK notification texts. Nothing is ever sent: rows land in store.outbox and
 * are shown in the UI. SMS without consent is recorded as skipped_no_consent.
 */
import { guestLink } from "@/lib/domain/links";
import { formatMoney } from "@/lib/domain/payment";
import { formatDateTime, formatTime } from "@/lib/domain/time";
import type {
  Guest,
  Location,
  OutboxKind,
  OutboxMessage,
  Reservation,
  WaitlistEntry,
} from "@/lib/domain/types";

export type DraftMessage = Omit<OutboxMessage, "id" | "createdAt">;

const guestWord = (n: number) => `${n} ${n === 1 ? "guest" : "guests"}`;

export function reservationMessages(
  kind: Extract<OutboxKind, "booking_confirmation" | "booking_cancelled" | "booking_updated" | "no_show_notice" | "reminder">,
  location: Location,
  r: Reservation,
  guest: Guest,
  extra = "",
): DraftMessage[] {
  const tz = location.timeZone;
  const when = formatDateTime(r.startsAt, tz);
  const link = guestLink(`/r/${r.manageToken}`);
  let subject: string;
  let line: string;
  switch (kind) {
    case "booking_confirmation":
      subject = `Your table at ${location.name} is booked`;
      line = `${location.name}: your table for ${guestWord(r.partySize)} on ${when} is booked. Code ${r.code}. Change or cancel: ${link}`;
      if (r.payment.kind === "deposit") line += ` Deposit paid: ${formatMoney(r.payment.amountCents)}.`;
      if (r.payment.kind === "card_hold") line += ` Card saved, nothing charged today.`;
      break;
    case "booking_updated":
      subject = `Your booking at ${location.name} was changed`;
      line = `${location.name}: your booking ${r.code} is now for ${guestWord(r.partySize)} on ${when}. Manage: ${link}`;
      break;
    case "booking_cancelled":
      subject = `Your booking at ${location.name} was cancelled`;
      line = `${location.name}: your booking ${r.code} for ${when} is cancelled.`;
      break;
    case "no_show_notice":
      subject = `We missed you at ${location.name}`;
      line = `${location.name}: we missed you for your ${formatTime(r.startsAt, tz)} booking (${r.code}).`;
      break;
    default:
      subject = `Reminder: ${location.name} on ${when}`;
      line = `${location.name}: reminder of your table for ${guestWord(r.partySize)} on ${when}. Change or cancel: ${link}`;
  }
  if (extra) line += ` ${extra}`;
  const base = { locationId: location.id, kind, reservationId: r.id, waitlistEntryId: null, guestId: guest.id };
  const out: DraftMessage[] = [];
  if (guest.phone) {
    out.push({
      ...base,
      channel: "sms",
      to: guest.phone,
      subject: null,
      body: line,
      status: r.smsConsent ? "mock_sent" : "skipped_no_consent",
    });
  }
  if (guest.email) {
    out.push({
      ...base,
      channel: "email",
      to: guest.email,
      subject,
      body: `Hi ${guest.firstName},\n\n${line}\n\n${location.name} · ${location.address} · ${location.phone}`,
      status: "mock_sent",
    });
  }
  return out;
}

export function waitlistMessage(
  kind: Extract<OutboxKind, "waitlist_joined" | "waitlist_table_ready" | "waitlist_cancelled">,
  location: Location,
  w: WaitlistEntry,
  graceMin = 10,
): DraftMessage[] {
  if (!w.phone) return [];
  const link = guestLink(`/w/${w.token}`);
  let body: string;
  if (kind === "waitlist_joined") {
    const quote =
      w.quotedMinHigh === 0 ? "We expect to seat you right away." : `Estimated wait ${w.quotedMinLow}-${w.quotedMinHigh} min.`;
    body = `${location.name}: ${w.name}, you're on the waitlist for ${guestWord(w.partySize)}. ${quote} Live status: ${link}`;
  } else if (kind === "waitlist_table_ready") {
    body = `${location.name}: ${w.name}, your table is ready. Please come to the host stand within ${graceMin} minutes. ${link}`;
  } else {
    body = `${location.name}: ${w.name}, you have been removed from the waitlist. We hope to see you another time.`;
  }
  return [
    {
      locationId: location.id,
      channel: "sms",
      kind,
      to: w.phone,
      subject: null,
      body,
      status: w.smsConsent ? "mock_sent" : "skipped_no_consent",
      reservationId: null,
      waitlistEntryId: w.id,
      guestId: w.guestId,
    },
  ];
}
