/**
 * Display formatting. Deterministic (no toLocaleString), so server and browser
 * render the same text. Usable from server and client components.
 */
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatLocalDate,
  formatLocalDateLong,
  formatLocalTime,
  formatTime,
  formatWeekdays,
  isLocalDate,
  localDateOf,
} from "@/lib/domain/time";
import { formatMoney } from "@/lib/domain/payment";
import type { Guest, ISODateTime, LocalDate } from "@/lib/domain/types";

export { formatTime, formatDate, formatDateTime, formatDuration, formatLocalTime, formatLocalDate, formatMoney, formatWeekdays };

/**
 * "Friday, December 11, 2026". Accepts a calendar date ("2026-12-11") or an
 * instant + time zone.
 */
export function formatDateLong(value: LocalDate | ISODateTime, timeZone?: string): string {
  if (isLocalDate(value)) return formatLocalDateLong(value);
  return formatLocalDateLong(localDateOf(value, timeZone ?? "UTC"));
}

/** "+15550100142" -> "(555) 010-0142"; other numbers are returned as they are. */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (ten.length === 10 && (phone.startsWith("+1") || !phone.startsWith("+"))) {
    return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
  }
  return phone;
}

/** "Ava Martin"; falls back to `fallback` ("Guest") when there is no guest. */
export function guestName(
  guest: Pick<Guest, "firstName" | "lastName"> | null | undefined,
  fallback = "Guest",
): string {
  if (!guest) return fallback;
  const name = `${guest.firstName ?? ""} ${guest.lastName ?? ""}`.trim();
  return name || fallback;
}

/** "2 guests" / "1 guest" */
export function formatParty(partySize: number): string {
  return `${partySize} ${partySize === 1 ? "guest" : "guests"}`;
}

/** Wait quote: "Now", "About 20 min", "20–35 min" */
export function formatQuote(minLow: number, minHigh: number): string {
  if (minHigh <= 0) return "Now";
  if (minLow === minHigh) return `About ${minLow} min`;
  return `${minLow}–${minHigh} min`;
}

/** Countdown for a seated table: 45 -> "45 min left", -12 -> "12 min over", 0 -> "Time is up" */
export function formatRemaining(minutesRemaining: number): string {
  if (minutesRemaining > 0) return `${formatDuration(minutesRemaining)} left`;
  if (minutesRemaining === 0) return "Time is up";
  return `${formatDuration(-minutesRemaining)} over`;
}

/** "in 20 min", "5 min ago", "now" for an instant relative to (demo) now. */
export function formatRelative(target: ISODateTime | number | Date, now: Date | number): string {
  const t = typeof target === "string" ? Date.parse(target) : +target;
  const diff = Math.round((t - +now) / 60_000);
  if (diff === 0) return "now";
  return diff > 0 ? `in ${formatDuration(diff)}` : `${formatDuration(-diff)} ago`;
}
