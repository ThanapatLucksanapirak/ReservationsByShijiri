/**
 * Read models: the staff snapshot and the PUBLIC views (which must never leak
 * other guests, staff notes or tokens).
 */
import { getAvailability } from "@/lib/domain/availability";
import { freeCancelUntil, isInsideCancelWindow, policyText as policyTextOf, matchPaymentRule } from "@/lib/domain/payment";
import { findCandidates, tableLabelOf, turnMinutes } from "@/lib/domain/scoring";
import { deriveTableStates } from "@/lib/domain/status";
import { businessDateOf, businessDayStartMs } from "@/lib/domain/businessDay";
import { addDays, addMinutes, formatLocalTime, formatWeekdays, localDateOf, ms } from "@/lib/domain/time";
import { quoteWait } from "@/lib/domain/waitlist";
import type {
  AvailabilityResult,
  DemoClock,
  GuestProfile,
  ID,
  ISODateTime,
  LocalDate,
  Location,
  PublicLocation,
  PublicReservation,
  PublicWaitlistStatus,
  Reservation,
  StaffSnapshot,
  TableCandidate,
  WaitQuote,
  WaitlistEntry,
} from "@/lib/domain/types";
import { invalid, notFound } from "./errors";
import { engineState, findLocation, getConfig, nowIso, type Store } from "./store";

/** Newest rows of the mock outbox / audit log sent with every poll. */
export const SNAPSHOT_OUTBOX_LIMIT = 100;
export const SNAPSHOT_AUDIT_LIMIT = 100;

export function demoClock(s: Store): DemoClock {
  return { offsetMs: s.clock.isReal ? 0 : s.clock.offsetMs, isReal: s.clock.isReal, now: nowIso(s) };
}

const LIVE_RESERVATION = new Set(["booked", "confirmed", "arrived", "seated"]);

/**
 * The staff poll payload (GET /api/state, every ~3 s per screen). Bounded:
 * history that ended before the START OF YESTERDAY's business day is left out
 * (live rows and every future reservation are always kept), outbox and audit
 * are the newest SNAPSHOT_*_LIMIT rows, and `guests` holds only the guests
 * that appear in this location's rows (never other locations' guests).
 * The full history stays in the store (guest profile, /api/guests/[id]).
 */
export function buildSnapshot(s: Store, locationId: ID): StaffSnapshot {
  const config = getConfig(s, locationId);
  const full = engineState(s, locationId);
  const now = nowIso(s);
  // Rows of business days before YESTERDAY are history (the host can still page back one day).
  const yesterday = addDays(businessDateOf(config, now), -1);
  const cutoff = businessDayStartMs(config, yesterday);
  const recent = (t: string) => ms(t) >= cutoff;
  const reservations = full.reservations.filter((r) => LIVE_RESERVATION.has(r.status) || recent(r.startsAt));
  const keptRes = new Set(reservations.map((r) => r.id));
  const visits = full.visits.filter((v) => v.status === "seated" || recent(v.seatedAt));
  const waitlist = full.waitlist.filter((w) => w.status === "waiting" || w.status === "notified" || recent(w.joinedAt));
  const state = {
    reservations,
    reservationTables: full.reservationTables.filter((l) => keptRes.has(l.reservationId) || ms(l.endsAt) >= cutoff),
    visits,
    holds: full.holds.filter((h) => ms(h.endsAt) >= cutoff),
    waitlist,
  };
  const guestIds = new Set<ID>();
  for (const r of reservations) if (r.guestId) guestIds.add(r.guestId);
  for (const v of visits) if (v.guestId) guestIds.add(v.guestId);
  for (const w of waitlist) if (w.guestId) guestIds.add(w.guestId);
  return {
    version: s.version,
    clock: demoClock(s),
    organization: s.organization,
    locations: s.locations,
    config,
    // The business day, not the calendar day: "tonight" runs past midnight until close-out (E2).
    today: businessDateOf(config, now),
    guests: s.guests.filter((g) => guestIds.has(g.id)),
    ...state,
    tableStates: deriveTableStates(config, state, now),
    alerts: s.alerts.filter((a) => a.locationId === locationId && (a.status === "active" || ms(a.resolvedAt ?? a.createdAt) >= cutoff)),
    outbox: s.outbox.filter((m) => m.locationId === locationId).slice(-SNAPSHOT_OUTBOX_LIMIT),
    audit: s.audit.filter((a) => a.locationId === locationId || a.locationId === null).slice(-SNAPSHOT_AUDIT_LIMIT),
  };
}

function publicLocationRef(location: Location) {
  return {
    id: location.id,
    name: location.name,
    address: location.address,
    phone: location.phone,
    timeZone: location.timeZone,
    isMock: location.isMock,
  };
}

export function publicLocations(s: Store): PublicLocation[] {
  const now = nowIso(s);
  return s.locations
    .filter((l) => l.active)
    .map((location): PublicLocation => {
      const cfg = getConfig(s, location.id);
      const periods = cfg.servicePeriods.filter((p) => p.active);
      const today = localDateOf(now, location.timeZone);
      return {
        id: location.id,
        name: location.name,
        isMock: location.isMock,
        address: location.address,
        phone: location.phone,
        timeZone: location.timeZone,
        blurb: location.blurb ?? "",
        hours: periods.map((p) => ({
          name: p.name,
          weekdays: p.weekdays,
          opensAt: p.opensAt,
          closesAt: p.closesAt,
          firstSeating: p.firstSeating,
          lastSeating: p.lastSeating,
        })),
        hoursSummary: periods.map(
          (p) => `${p.name}: ${formatWeekdays(p.weekdays)}, ${formatLocalTime(p.opensAt)} – ${formatLocalTime(p.closesAt)}`,
        ),
        minPartySize: cfg.bookingRules.minPartySize,
        maxOnlinePartySize: cfg.bookingRules.maxOnlinePartySize,
        bookingWindowDays: cfg.bookingRules.bookingWindowDays,
        today,
        lastBookableDate: addDays(today, cfg.bookingRules.bookingWindowDays),
      };
    });
}

export function publicAvailability(
  s: Store,
  q: { locationId: ID; date: LocalDate; partySize: number; ignoreToken?: string | null },
): AvailabilityResult {
  const location = findLocation(s, q.locationId);
  if (!location.active) throw notFound("Location");
  const cfg = getConfig(s, q.locationId);
  if (q.partySize < cfg.bookingRules.minPartySize) {
    throw invalid("partySize", `Party size must be at least ${cfg.bookingRules.minPartySize}.`);
  }
  const ignore = q.ignoreToken
    ? s.reservations.find((r) => r.manageToken === q.ignoreToken && r.locationId === q.locationId)?.id ?? null
    : null;
  return getAvailability(cfg, engineState(s, q.locationId), {
    date: q.date,
    partySize: q.partySize,
    source: "online",
    now: nowIso(s),
    ignoreReservationId: ignore,
  });
}

export function toPublicReservation(s: Store, r: Reservation): PublicReservation {
  const location = findLocation(s, r.locationId);
  const guest = s.guests.find((g) => g.id === r.guestId);
  const now = nowIso(s);
  const open = r.status === "booked" || r.status === "confirmed";
  return {
    code: r.code,
    manageToken: r.manageToken,
    status: r.status,
    date: r.date,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    durationMin: r.durationMin,
    partySize: r.partySize,
    occasion: r.occasion,
    dietary: r.dietary,
    notes: r.notes,
    smsConsent: r.smsConsent,
    guest: {
      firstName: guest?.firstName ?? "",
      lastName: guest?.lastName ?? "",
      phone: guest?.phone ?? "",
      email: guest?.email ?? null,
    },
    location: publicLocationRef(location),
    payment: r.payment,
    policyText: r.policyConsent?.text ?? null,
    policyVersion: r.policyConsent?.policyVersion ?? null,
    canCancelFree: !isInsideCancelWindow(r.payment, r.startsAt, now),
    freeCancelUntil: freeCancelUntil(r.payment, r.startsAt),
    canModify: open && ms(r.startsAt) > ms(now),
    holdUntil: addMinutes(r.startsAt, getConfig(s, r.locationId).bookingRules.noShowGraceMin),
    createdAt: r.createdAt,
    cancelledAt: r.cancelledAt,
  };
}

export function findReservationByToken(s: Store, token: string): Reservation {
  const r = typeof token === "string" && token.length >= 8 ? s.reservations.find((x) => x.manageToken === token) : null;
  if (!r) throw notFound("Reservation");
  return r;
}
export function findWaitlistByToken(s: Store, token: string): WaitlistEntry {
  const w = typeof token === "string" && token.length >= 8 ? s.waitlist.find((x) => x.token === token) : null;
  if (!w) throw notFound("Waitlist entry");
  return w;
}

export function toPublicWaitlistStatus(s: Store, w: WaitlistEntry): PublicWaitlistStatus {
  const cfg = getConfig(s, w.locationId);
  const base = {
    status: w.status,
    leftReason: w.status === "left" ? w.leftReason : null,
    name: w.name,
    partySize: w.partySize,
    quotedMinLow: w.quotedMinLow,
    quotedMinHigh: w.quotedMinHigh,
    location: publicLocationRef(cfg.location),
    joinedAt: w.joinedAt,
    notifiedAt: w.notifiedAt,
    notifyGraceMin: cfg.bookingRules.waitlistNotifyGraceMin,
    hasPhone: Boolean(w.phone) && w.smsConsent,
  };
  if (w.status === "seated" || w.status === "left") {
    return { ...base, partiesAhead: 0, minLow: 0, minHigh: 0, estimatedSeatAt: null };
  }
  const state = engineState(s, w.locationId);
  const quote = quoteWait(cfg, state, { partySize: w.partySize, now: nowIso(s), forEntryId: w.id });
  // W3: only parties competing for the same tables count as ahead.
  const partiesAhead = quote.partiesAhead;
  if (w.status === "notified") {
    return { ...base, partiesAhead, minLow: 0, minHigh: 0, estimatedSeatAt: nowIso(s) };
  }
  return {
    ...base,
    partiesAhead,
    minLow: quote.minLow,
    minHigh: quote.minHigh,
    estimatedSeatAt: quote.estimatedSeatAt,
    ...(quote.capped ? { capped: true } : {}),
  };
}

export function waitQuote(s: Store, q: { locationId: ID; partySize: number }): WaitQuote {
  const cfg = getConfig(s, q.locationId);
  return quoteWait(cfg, engineState(s, q.locationId), { partySize: q.partySize, now: nowIso(s) });
}

export interface SuggestResult {
  /** Best three that fit the full turn. */
  candidates: TableCandidate[];
  /** Every valid candidate, best first (includes short ones when allowShort). */
  all: TableCandidate[];
  durationMin: number;
  at: ISODateTime;
}

export function suggestTables(
  s: Store,
  q: { locationId: ID; partySize: number; at?: ISODateTime | null; reservationId?: ID | null; allowShort?: boolean; areaId?: ID | null },
): SuggestResult {
  const cfg = getConfig(s, q.locationId);
  const now = nowIso(s);
  const reservation = q.reservationId ? s.reservations.find((r) => r.id === q.reservationId && r.locationId === q.locationId) : null;
  if (q.reservationId && !reservation) throw notFound("Reservation");
  const at = q.at ?? now;
  const durationMin = turnMinutes(cfg.turnTimeRules, q.partySize);
  const all = findCandidates(cfg, engineState(s, q.locationId), {
    partySize: q.partySize,
    startsAt: at,
    durationMin,
    source: "staff",
    now,
    ignoreReservationId: reservation?.id ?? null,
    allowShort: q.allowShort ?? true,
    preferredAreaId: q.areaId ?? null,
    assignedTableIds: reservation?.tableIds,
  });
  return { candidates: all.filter((c) => c.fitsFullTurn).slice(0, 3), all, durationMin, at };
}

export function guestProfile(s: Store, guestId: ID): GuestProfile {
  const guest = s.guests.find((g) => g.id === guestId);
  if (!guest) throw notFound("Guest");
  const locName = (id: ID) => s.locations.find((l) => l.id === id)?.name ?? "Unknown location";
  const label = (r: Reservation) => {
    try {
      return r.tableIds.length ? tableLabelOf(getConfig(s, r.locationId), r.tableIds) : "";
    } catch {
      return "";
    }
  };
  return {
    guest,
    reservations: s.reservations
      .filter((r) => r.guestId === guestId)
      .sort((a, b) => ms(b.startsAt) - ms(a.startsAt))
      .map((r) => ({ ...r, locationName: locName(r.locationId), tableLabel: label(r) })),
    visits: s.visits
      .filter((v) => v.guestId === guestId)
      .sort((a, b) => ms(b.seatedAt) - ms(a.seatedAt))
      .map((v) => ({ ...v, locationName: locName(v.locationId) })),
    waitlist: s.waitlist
      .filter((w) => w.guestId === guestId)
      .sort((a, b) => ms(b.joinedAt) - ms(a.joinedAt))
      .map((w) => ({ ...w, locationName: locName(w.locationId) })),
  };
}

/** Payment rule + policy text a guest would see for this party/date (used by PATCH previews). */
export function policyFor(s: Store, locationId: ID, partySize: number, date: LocalDate) {
  const cfg = getConfig(s, locationId);
  const rule = matchPaymentRule(cfg.paymentRules, partySize, date);
  return { rule, text: policyTextOf(rule, cfg.location) };
}
