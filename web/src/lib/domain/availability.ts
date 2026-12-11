/**
 * Availability: which times we offer a party on a date. PURE.
 * A slot is offered ONLY if a single table or predefined combination is free
 * for the FULL turn time (+ buffer). See research 10 section 4.2.
 */
import { buildBusy, type BusyMap } from "./busy";
import { matchPaymentRule, policyText } from "./payment";
import { findCandidates, turnMinutes } from "./scoring";
import {
  MINUTE_MS,
  addDays,
  diffDays,
  formatLocalTime,
  generateSlots,
  localDateOf,
  ms,
  periodRunsOn,
  slotBucketStart,
  timeToMinutes,
  utcToLocal,
} from "./time";
import type {
  AvailabilityResult,
  EngineState,
  ID,
  ISODateTime,
  LocalDate,
  LocationConfig,
  ReservationSource,
  ServicePeriod,
  SlotOption,
  SlotReason,
  TableCandidate,
} from "./types";

/** Staff may book a time that started up to this many minutes ago. */
export const STAFF_PAST_TOLERANCE_MIN = 15;
/** How many following days we scan for alternatives. */
export const ALTERNATIVE_SCAN_DAYS = 21;
export const MAX_ALTERNATIVE_DATES = 3;

const isOnline = (source: ReservationSource) => source === "online";

/** Reservations that count toward pacing (not cancelled / no-show). */
function pacingLoad(
  cfg: LocationConfig,
  state: EngineState,
  bucketStart: number,
  bucketEnd: number,
  ignoreReservationId?: ID | null,
): { covers: number; parties: number } {
  let covers = 0;
  let parties = 0;
  for (const r of state.reservations) {
    if (r.locationId !== cfg.location.id) continue;
    if (r.status === "cancelled" || r.status === "no_show") continue;
    if (r.source === "walk_in") continue;
    if (ignoreReservationId && r.id === ignoreReservationId) continue;
    const t = ms(r.startsAt);
    if (t >= bucketStart && t < bucketEnd) {
      covers += r.partySize;
      parties += 1;
    }
  }
  return { covers, parties };
}

export interface SlotCheckQuery {
  startsAt: ISODateTime;
  partySize: number;
  source: ReservationSource;
  now: ISODateTime;
  ignoreReservationId?: ID | null;
  /** Staff only: ignore pacing caps. */
  overridePacing?: boolean;
  busy?: BusyMap;
}

export interface SlotCheck {
  ok: boolean;
  reason: SlotReason | "not_a_slot";
  period: ServicePeriod | null;
  durationMin: number;
  /** Full-turn candidates, best first (empty unless everything else passed). */
  candidates: TableCandidate[];
}

/** The service period an instant belongs to (online: must be an exact slot). */
function periodFor(cfg: LocationConfig, startsAt: ISODateTime, source: ReservationSource): ServicePeriod | null {
  const tz = cfg.location.timeZone;
  const local = utcToLocal(startsAt, tz);
  const minute = timeToMinutes(local.time);
  for (const p of cfg.servicePeriods) {
    if (!periodRunsOn(p, local.date)) continue;
    if (isOnline(source)) {
      if (generateSlots(p, local.date, tz).some((s) => s.startsAt === new Date(ms(startsAt)).toISOString())) return p;
    } else if (minute >= timeToMinutes(p.opensAt) && minute <= timeToMinutes(p.lastSeating)) {
      return p;
    }
  }
  return null;
}

/**
 * The single source of truth for "may this party start at this instant?".
 * Used for every slot in getAvailability and re-run inside the booking command.
 */
export function checkSlot(cfg: LocationConfig, state: EngineState, q: SlotCheckQuery): SlotCheck {
  const tz = cfg.location.timeZone;
  const rules = cfg.bookingRules;
  const durationMin = turnMinutes(cfg.turnTimeRules, q.partySize);
  const start = ms(q.startsAt);
  const nowMs = ms(q.now);
  const online = isOnline(q.source);
  const fail = (reason: SlotCheck["reason"], period: ServicePeriod | null = null): SlotCheck => ({
    ok: false,
    reason,
    period,
    durationMin,
    candidates: [],
  });

  const date = localDateOf(q.startsAt, tz);
  const anyPeriodToday = cfg.servicePeriods.some((p) => periodRunsOn(p, date));
  if (!anyPeriodToday) return fail("closed");
  const period = periodFor(cfg, q.startsAt, q.source);
  if (!period) return fail("not_a_slot");

  if (online ? start < nowMs : start < nowMs - STAFF_PAST_TOLERANCE_MIN * MINUTE_MS) return fail("past", period);
  if (online) {
    const today = localDateOf(q.now, tz);
    if (diffDays(today, date) > rules.bookingWindowDays) return fail("outside_window", period);
    if (start < nowMs + rules.sameDayCutoffMin * MINUTE_MS) return fail("cutoff", period);
  }

  if (!(q.overridePacing && !online)) {
    const bucketIso = slotBucketStart(period, q.startsAt, tz);
    const bucketStart = bucketIso ? ms(bucketIso) : start;
    const bucketEnd = bucketStart + Math.max(5, period.slotIntervalMin) * MINUTE_MS;
    const load = pacingLoad(cfg, state, bucketStart, bucketEnd, q.ignoreReservationId);
    if (period.maxCoversPerSlot !== null && load.covers + q.partySize > period.maxCoversPerSlot) {
      return fail("pacing", period);
    }
    if (period.maxPartiesPerSlot !== null && load.parties + 1 > period.maxPartiesPerSlot) {
      return fail("pacing", period);
    }
  }

  const candidates = findCandidates(cfg, state, {
    partySize: q.partySize,
    startsAt: q.startsAt,
    durationMin,
    source: q.source,
    now: q.now,
    ignoreReservationId: q.ignoreReservationId,
    busy: q.busy,
  });
  if (candidates.length === 0) return fail("no_table", period);
  return { ok: true, reason: null, period, durationMin, candidates };
}

export interface AvailabilityQuery {
  date: LocalDate;
  partySize: number;
  source: ReservationSource;
  now: ISODateTime;
  ignoreReservationId?: ID | null;
  overridePacing?: boolean;
  /** Default true. */
  includeAlternatives?: boolean;
}

export function getAvailability(cfg: LocationConfig, state: EngineState, q: AvailabilityQuery): AvailabilityResult {
  const tz = cfg.location.timeZone;
  const online = isOnline(q.source);
  const paymentRule = matchPaymentRule(cfg.paymentRules, q.partySize, q.date);
  const result: AvailabilityResult = {
    locationId: cfg.location.id,
    date: q.date,
    partySize: q.partySize,
    callUs: online && q.partySize > cfg.bookingRules.maxOnlinePartySize,
    closed: false,
    slots: [],
    alternatives: [],
    paymentRule,
    policyText: policyText(paymentRule, cfg.location),
  };
  if (result.callUs) return result;

  const periods = cfg.servicePeriods
    .filter((p) => periodRunsOn(p, q.date))
    .sort((a, b) => timeToMinutes(a.firstSeating) - timeToMinutes(b.firstSeating));
  if (periods.length === 0) {
    result.closed = true;
  } else {
    const busy = buildBusy(cfg, state, q.now, { ignoreReservationId: q.ignoreReservationId });
    const seen = new Set<string>();
    for (const period of periods) {
      for (const slot of generateSlots(period, q.date, tz)) {
        if (seen.has(slot.startsAt)) continue;
        seen.add(slot.startsAt);
        const check = checkSlot(cfg, state, {
          startsAt: slot.startsAt,
          partySize: q.partySize,
          source: q.source,
          now: q.now,
          ignoreReservationId: q.ignoreReservationId,
          overridePacing: q.overridePacing,
          busy,
        });
        result.slots.push({
          startsAt: slot.startsAt,
          localTime: slot.localTime,
          label: formatLocalTime(slot.localTime),
          servicePeriodId: period.id,
          servicePeriodName: period.name,
          durationMin: check.durationMin,
          available: check.ok,
          reason: check.ok ? null : check.reason === "not_a_slot" ? "closed" : check.reason,
        });
      }
    }
    result.slots.sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
  }

  if (q.includeAlternatives !== false && !result.slots.some((s) => s.available)) {
    const today = localDateOf(q.now, tz);
    const from = diffDays(today, q.date) < 0 ? today : q.date;
    for (let i = 1; i <= ALTERNATIVE_SCAN_DAYS && result.alternatives.length < MAX_ALTERNATIVE_DATES; i++) {
      const date = addDays(from, i);
      if (online && diffDays(today, date) > cfg.bookingRules.bookingWindowDays) break;
      const other = getAvailability(cfg, state, { ...q, date, includeAlternatives: false });
      const open = other.slots.filter((s) => s.available);
      if (open.length > 0) result.alternatives.push({ date, slots: open });
    }
  }
  return result;
}

/** Up to `count` open slots nearest to an instant (same date). */
export function nearestOpenSlots(result: AvailabilityResult, startsAt: ISODateTime, count = 5): SlotOption[] {
  const target = ms(startsAt);
  return result.slots
    .filter((s) => s.available)
    .sort((a, b) => Math.abs(ms(a.startsAt) - target) - Math.abs(ms(b.startsAt) - target))
    .slice(0, count)
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
}
