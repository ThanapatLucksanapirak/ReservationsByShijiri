/**
 * Waitlist quote = table-inventory simulation (research 04 section 3,
 * approach 4). PURE.
 *
 * For every table / combination that fits a party we compute the earliest
 * time it is free for the party's FULL turn, given seated visits' expected
 * ends, upcoming reservation locks and holds. The queue ahead is assigned in
 * order; the quote is this party's projected time, rounded up to 5 minutes and
 * shown as a 15-minute range (we err high).
 */
import { addBusy, buildBusy, isFree, type BusyMap } from "./busy";
import { businessDateOf, lastSeatingMs } from "./businessDay";
import { fittingUnits, turnMinutes, type SeatingUnit } from "./scoring";
import { MINUTE_MS, formatTime, ms } from "./time";
import type { EngineState, ID, ISODateTime, LocationConfig, WaitQuote, WaitlistEntry } from "./types";

/** A party past its expected end is assumed to need this much longer. */
export const OVERDUE_ASSUMED_MIN = 10;
export const QUOTE_ROUND_MIN = 5;
export const QUOTE_RANGE_MIN = 15;
/**
 * Never quote more than this many minutes. A longer simulated wait is not a
 * promise anyone can keep (the queue changes long before), so the quote is
 * clamped and flagged `capped` for "over 2 hours" style copy.
 */
export const QUOTE_MAX_MIN = 120;

/**
 * The cap for a quote made at `nowMs`: QUOTE_MAX_MIN, or the minutes left until
 * today's last seating when that is sooner (0 once the last seating has passed).
 */
export function quoteCap(cfg: LocationConfig, nowMs: number): { minutes: number; reason: "max" | "end_of_service"; endMs: number | null } {
  const endMs = lastSeatingMs(cfg, businessDateOf(cfg, nowMs));
  if (endMs !== null) {
    const toEnd = Math.max(0, Math.floor((endMs - nowMs) / MINUTE_MS));
    if (toEnd < QUOTE_MAX_MIN) return { minutes: toEnd, reason: "end_of_service", endMs };
  }
  return { minutes: QUOTE_MAX_MIN, reason: "max", endMs };
}

/** Entries still in the queue, oldest first. */
export function activeQueue(state: EngineState, locationId: ID): WaitlistEntry[] {
  return state.waitlist
    .filter((w) => w.locationId === locationId && (w.status === "waiting" || w.status === "notified"))
    .sort((a, b) => ms(a.joinedAt) - ms(b.joinedAt) || a.id.localeCompare(b.id));
}

function earliestStart(
  busy: BusyMap,
  unit: SeatingUnit,
  nowMs: number,
  durationMs: number,
): number {
  const points = new Set<number>([nowMs]);
  for (const id of unit.tableIds) for (const b of busy.get(id) ?? []) if (b.end > nowMs) points.add(b.end);
  const sorted = [...points].sort((a, b) => a - b);
  for (const t of sorted) if (isFree(busy, unit.tableIds, t, t + durationMs)) return t;
  return sorted[sorted.length - 1];
}

function place(
  cfg: LocationConfig,
  busy: BusyMap,
  partySize: number,
  nowMs: number,
): { unit: SeatingUnit; start: number } | null {
  const units = fittingUnits(cfg, partySize, "walk_in");
  if (units.length === 0) return null;
  const durationMs =
    (turnMinutes(cfg.turnTimeRules, partySize) + Math.max(0, cfg.bookingRules.bufferMin)) * MINUTE_MS;
  let best: { unit: SeatingUnit; start: number } | null = null;
  for (const unit of units) {
    const start = earliestStart(busy, unit, nowMs, durationMs);
    if (
      !best ||
      start < best.start ||
      (start === best.start &&
        (unit.tableIds.length < best.unit.tableIds.length ||
          (unit.tableIds.length === best.unit.tableIds.length &&
            (unit.maxSeats < best.unit.maxSeats ||
              (unit.maxSeats === best.unit.maxSeats && unit.priority < best.unit.priority)))))
    ) {
      best = { unit, start };
    }
  }
  if (best) addBusy(busy, best.unit.tableIds, best.start, best.start + durationMs);
  return best;
}

/**
 * W3: the parties ahead that actually compete with a party of `partySize`:
 * those that could sit at one of the tables (or combinations) this party could
 * use. Two 2-tops ahead of a party of 6 do not make it wait.
 */
export function competingAhead(cfg: LocationConfig, ahead: readonly WaitlistEntry[], partySize: number): WaitlistEntry[] {
  const mine = new Set(fittingUnits(cfg, partySize, "walk_in").flatMap((u) => u.tableIds));
  if (mine.size === 0) return [];
  return ahead.filter((w) => fittingUnits(cfg, w.partySize, "walk_in").some((u) => u.tableIds.some((id) => mine.has(id))));
}

export interface WaitQuoteQuery {
  partySize: number;
  now: ISODateTime;
  /** Quote for an entry already in the queue (only the parties ahead of it count). */
  forEntryId?: ID | null;
}

export function quoteWait(cfg: LocationConfig, state: EngineState, q: WaitQuoteQuery): WaitQuote {
  const tz = cfg.location.timeZone;
  const nowMs = ms(q.now);
  const busy = buildBusy(cfg, state, q.now, { overdueGraceMin: OVERDUE_ASSUMED_MIN });
  const queue = activeQueue(state, cfg.location.id);
  const index = q.forEntryId ? queue.findIndex((w) => w.id === q.forEntryId) : -1;
  const ahead = index >= 0 ? queue.slice(0, index) : q.forEntryId ? [] : queue;

  // Every party ahead is placed (the floor fills in queue order), but only the
  // ones competing for this party's tables are counted as "ahead" (W3).
  for (const entry of ahead) place(cfg, busy, entry.partySize, nowMs);
  const mine = place(cfg, busy, q.partySize, nowMs);
  const competing = competingAhead(cfg, ahead, q.partySize).length;

  if (!mine) {
    return {
      partySize: q.partySize,
      partiesAhead: competing,
      minLow: 0,
      minHigh: 0,
      estimatedSeatAt: null,
      basis: `No table or combination fits a party of ${q.partySize}.`,
      canSeatNow: false,
      noFit: true,
    };
  }
  const waitMin = Math.max(0, (mine.start - nowMs) / MINUTE_MS);
  const canSeatNow = waitMin === 0;
  let minLow = canSeatNow ? 0 : Math.ceil(waitMin / QUOTE_ROUND_MIN) * QUOTE_ROUND_MIN;
  let minHigh = canSeatNow ? 0 : minLow + QUOTE_RANGE_MIN;
  let estimatedSeatAt = mine.start;
  const aheadText =
    competing === 0
      ? "no parties ahead for these tables"
      : `${competing} ${competing === 1 ? "party" : "parties"} ahead for these tables`;
  let basis = canSeatNow
    ? `${mine.unit.label} is free now for a full turn (${aheadText}).`
    : `${mine.unit.label} is expected to be free at ${formatTime(mine.start, tz)}, after current tables and upcoming reservations (${aheadText}).`;

  // Cap: never quote past QUOTE_MAX_MIN or the end of today's service.
  const cap = quoteCap(cfg, nowMs);
  let capped = false;
  if (!canSeatNow && waitMin > cap.minutes) {
    capped = true;
    minLow = cap.minutes;
    minHigh = cap.minutes;
    estimatedSeatAt = nowMs + cap.minutes * MINUTE_MS;
    basis =
      cap.reason === "end_of_service"
        ? `No table is expected before the last seating at ${formatTime(cap.endMs as number, tz)} (${aheadText}).`
        : `The wait is over ${QUOTE_MAX_MIN / 60} hours (${aheadText}), so no time is promised.`;
  } else {
    // Rounding / the range must not poke past the cap either.
    minLow = Math.min(minLow, cap.minutes);
    minHigh = Math.max(minLow, Math.min(minHigh, cap.minutes));
  }
  return {
    partySize: q.partySize,
    partiesAhead: competing,
    minLow,
    minHigh,
    estimatedSeatAt: new Date(estimatedSeatAt).toISOString(),
    basis,
    canSeatNow,
    noFit: false,
    ...(capped ? { capped: true, capReason: cap.reason } : {}),
  };
}
