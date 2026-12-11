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
import { fittingUnits, turnMinutes, type SeatingUnit } from "./scoring";
import { MINUTE_MS, formatTime, ms } from "./time";
import type { EngineState, ID, ISODateTime, LocationConfig, WaitQuote, WaitlistEntry } from "./types";

/** A party past its expected end is assumed to need this much longer. */
export const OVERDUE_ASSUMED_MIN = 10;
export const QUOTE_ROUND_MIN = 5;
export const QUOTE_RANGE_MIN = 15;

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

  for (const entry of ahead) place(cfg, busy, entry.partySize, nowMs);
  const mine = place(cfg, busy, q.partySize, nowMs);

  if (!mine) {
    return {
      partySize: q.partySize,
      partiesAhead: ahead.length,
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
  const minLow = canSeatNow ? 0 : Math.ceil(waitMin / QUOTE_ROUND_MIN) * QUOTE_ROUND_MIN;
  const minHigh = canSeatNow ? 0 : minLow + QUOTE_RANGE_MIN;
  const aheadText =
    ahead.length === 0 ? "no parties ahead" : `${ahead.length} ${ahead.length === 1 ? "party" : "parties"} ahead`;
  const basis = canSeatNow
    ? `${mine.unit.label} is free now for a full turn (${aheadText}).`
    : `${mine.unit.label} is expected to be free at ${formatTime(mine.start, tz)}, after current tables and upcoming reservations (${aheadText}).`;
  return {
    partySize: q.partySize,
    partiesAhead: ahead.length,
    minLow,
    minHigh,
    estimatedSeatAt: new Date(mine.start).toISOString(),
    basis,
    canSeatNow,
    noFit: false,
  };
}
