/**
 * Same-day online cutoff, for display only (availability already enforces it). PURE.
 */
import { getAvailability } from "@/lib/domain/availability";
import { MINUTE_MS, formatDuration, formatTime, localDateOf, ms } from "@/lib/domain/time";
import type { EngineState, ISODateTime, LocalDate, LocationConfig, SlotOption } from "@/lib/domain/types";

export interface OnlineBookingStatus {
  date: LocalDate;
  partySize: number;
  cutoffMin: number;
  /** Online slots must start at or after this instant (now + cutoff). */
  cutoffAt: ISODateTime;
  /** Next slot a guest can still book online today for `partySize`. */
  nextSlot: SlotOption | null;
  /** No service today at all. */
  closedToday: boolean;
  /** Service today, but no more online slots (cutoff, passed or full). */
  closedForTonight: boolean;
  /** First online opening on a later day (when tonight is closed or full). */
  nextDay: { date: LocalDate; slot: SlotOption } | null;
  /** One plain sentence for the host. */
  summary: string;
}

export function onlineBookingStatus(
  config: LocationConfig,
  state: EngineState,
  now: ISODateTime,
  partySize = 2,
): OnlineBookingStatus {
  const tz = config.location.timeZone;
  const cutoffMin = config.bookingRules.sameDayCutoffMin;
  const date = localDateOf(now, tz);
  const cutoffAt = new Date(ms(now) + cutoffMin * MINUTE_MS).toISOString();
  const result = getAvailability(config, state, { date, partySize, source: "online", now });
  const nextSlot = result.slots.find((s) => s.available) ?? null;
  const closedToday = result.closed;
  const stillAhead = result.slots.some((s) => ms(s.startsAt) >= ms(now));
  const closedForTonight = !closedToday && !nextSlot;
  const alt = result.alternatives[0];
  const nextDay = alt && alt.slots[0] ? { date: alt.date, slot: alt.slots[0] } : null;

  let summary: string;
  if (closedToday) {
    summary = "Closed today. Online booking is open for later dates.";
  } else if (nextSlot) {
    summary = `Online booking is open. Next table for ${partySize}: ${nextSlot.label}. Times before ${formatTime(cutoffAt, tz)} are phone and walk-in only.`;
  } else if (stillAhead) {
    summary = `Online booking is closed for tonight (it stops ${formatDuration(cutoffMin)} before each time, or tonight is full). Phone and walk-ins only.`;
  } else {
    summary = "Service is over for today. Online booking is open for later dates.";
  }
  return { date, partySize, cutoffMin, cutoffAt, nextSlot, closedToday, closedForTonight, nextDay, summary };
}
