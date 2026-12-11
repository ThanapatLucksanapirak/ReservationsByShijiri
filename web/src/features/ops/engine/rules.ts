/**
 * The time-rule engine (docs/research/10-opentable-intelligent-automation.md 3.2,
 * docs/design/host-admin.md section 4). PURE: no React, no Next, no Date.now().
 *
 *   evaluateRules(input) -> RuleEffect[]
 *
 * Deterministic and idempotent:
 * - every alert has a stable key ("late_arrival:res_4");
 * - a raise is only emitted when no alert with that key exists in ANY status
 *   (so a dismissed alert never comes back), and the server dedupes again;
 * - a resolve is only emitted for an ACTIVE alert whose condition has cleared.
 * So on a steady state a second evaluation returns [] (nothing to do).
 *
 * One alert per problem (A1): alerts are keyed by booking or table. A table conflict
 * replaces the over-turn alerts of the tables it names (one card for a combined
 * booking), a late / no-show card replaces the conflict of a guest who is not here,
 * and an escalation (late -> no-show, heads-up -> late) replaces the earlier card.
 *
 * The engine never marks a no-show, never charges and never moves a party:
 * it only raises / resolves alerts, releases holds and queues mock messages.
 */
import { addBusy, buildBusy } from "@/lib/domain/busy";
import { businessDateOf } from "@/lib/domain/businessDay";
import { guestLink } from "@/lib/domain/links";
import { findCandidates, turnMinutes } from "@/lib/domain/scoring";
import { deriveTableStates } from "@/lib/domain/status";
import { MINUTE_MS, formatTime, ms } from "@/lib/domain/time";
import type { Alert, ID, Reservation, RuleEffect, Visit } from "@/lib/domain/types";
import {
  describeConflict,
  describeGuestWaiting,
  describeHeadsUp,
  describeHold,
  describeLate,
  describeNoShow,
  describeOverTurn,
  describeWaitlist,
  describeWaitlistFit,
  allergyOf,
  guestOf,
  HEADS_UP_AHEAD_MIN,
  isVip,
  readyTableFor,
  tablesOf,
  type AlertText,
  type TableNeed,
} from "./text";
import { ENGINE_ALERT_KINDS, type RuleInput, type Severity } from "./types";

export const alertKeys = {
  late: (reservationId: ID) => `late_arrival:${reservationId}`,
  noShow: (reservationId: ID) => `no_show_prompt:${reservationId}`,
  /** Over turn with nothing waiting: info (ambient only). */
  overTurn: (visitId: ID) => `over_turn:${visitId}`,
  /** Over turn while someone needs the table: warning card. */
  overTurnNeeded: (visitId: ID) => `over_turn:${visitId}:needed`,
  conflict: (reservationId: ID) => `upcoming_conflict:${reservationId}`,
  waitlist: (entryId: ID) => `waitlist_no_response:${entryId}`,
  hold: (holdId: ID) => `hold_released:${holdId}`,
  runningLateMessage: (reservationId: ID) => `running_late_check:${reservationId}`,
  guestWaiting: (reservationId: ID) => `guest_waiting:${reservationId}`,
  headsUp: (reservationId: ID) => `heads_up:${reservationId}`,
  /** Keyed by the table too: a different table is a new suggestion. */
  waitlistFit: (entryId: ID, tableIds: readonly ID[]) => `waitlist_fit:${entryId}:${[...tableIds].sort().join("+")}`,
};

const NOT_HERE_YET = (r: Reservation) => r.status === "booked" || r.status === "confirmed";
const UPCOMING = (r: Reservation) => r.status === "booked" || r.status === "confirmed" || r.status === "arrived";

type RaiseAlert = Extract<RuleEffect, { type: "raise_alert" }>["alert"];

/** Who needs a seated table soon (a booking on it, or a waitlist party with nowhere else to go). */
export function tableNeed(input: RuleInput, visit: Visit, nowMs: number): TableNeed | null {
  const rules = input.config.bookingRules;
  const horizon = nowMs + rules.conflictLookaheadMin * MINUTE_MS;
  const byId = new Map(input.reservations.map((r) => [r.id, r] as const));

  // 1. A reservation locked on one of these tables, due within the look-ahead.
  let best: TableNeed | null = null;
  for (const lock of input.reservationTables) {
    if (!visit.tableIds.includes(lock.tableId)) continue;
    if (lock.reservationId === visit.reservationId) continue;
    const r = byId.get(lock.reservationId);
    if (!r || !UPCOMING(r)) continue;
    if (ms(lock.startsAt) > horizon || ms(lock.endsAt) <= nowMs) continue;
    if (!best || (best.type === "reservation" && ms(lock.startsAt) < ms(best.at))) {
      best = { type: "reservation", reservation: r, at: lock.startsAt, tableId: lock.tableId };
    }
  }
  if (best) return best;

  // 2. A waitlist party that fits these tables and fits NO table that is open right now.
  const cfg = input.config;
  const states = deriveTableStates(cfg, input, nowMs);
  const openTables = cfg.tables.filter((t) => t.active && states.find((s) => s.tableId === t.id)?.status === "open");
  const fitsHere = (p: number) =>
    cfg.tables.some((t) => t.active && visit.tableIds.includes(t.id) && t.minSeats <= p && p <= t.maxSeats) ||
    cfg.combinations.some(
      (c) => c.active && c.tableIds.some((id) => visit.tableIds.includes(id)) && c.minSeats <= p && p <= c.maxSeats,
    );
  const fitsOpen = (p: number) => openTables.some((t) => t.minSeats <= p && p <= t.maxSeats);
  const queue = input.waitlist
    .filter((w) => w.locationId === cfg.location.id && (w.status === "waiting" || w.status === "notified"))
    .sort((a, b) => ms(a.joinedAt) - ms(b.joinedAt) || a.id.localeCompare(b.id));
  const entry = queue.find((w) => fitsHere(w.partySize) && !fitsOpen(w.partySize));
  return entry ? { type: "waitlist", entry } : null;
}

export function evaluateRules(input: RuleInput): RuleEffect[] {
  const cfg = input.config;
  const locationId = cfg.location.id;
  const rules = cfg.bookingRules;
  const nowMs = ms(input.now);
  const here = <T extends { locationId: ID }>(rows: T[]) => rows.filter((r) => r.locationId === locationId);
  const scoped: RuleInput = {
    ...input,
    reservations: here(input.reservations),
    reservationTables: here(input.reservationTables),
    visits: here(input.visits),
    holds: here(input.holds),
    waitlist: here(input.waitlist),
    alerts: here(input.alerts),
  };

  const effects: RuleEffect[] = [];
  /** key -> status, updated as we emit so one evaluation never contradicts itself. */
  const known = new Map<string, Alert["status"]>(scoped.alerts.map((a) => [a.key, a.status] as const));
  /** Keys whose condition holds right now (raised or not). Active engine alerts outside this set get resolved. */
  const holding = new Set<string>();

  const raise = (key: string, alert: Omit<RaiseAlert, "key">): boolean => {
    holding.add(key);
    if (known.has(key)) return false;
    known.set(key, "active");
    effects.push({ type: "raise_alert", alert: { ...alert, key } });
    return true;
  };
  const base = (
    kind: RaiseAlert["kind"],
    severity: Severity,
    text: AlertText,
    refs: Partial<Pick<RaiseAlert, "reservationId" | "visitId" | "tableId" | "waitlistEntryId">>,
  ): Omit<RaiseAlert, "key"> => ({
    locationId,
    kind,
    severity,
    title: text.title,
    body: text.body,
    reservationId: refs.reservationId ?? null,
    visitId: refs.visitId ?? null,
    tableId: refs.tableId ?? null,
    waitlistEntryId: refs.waitlistEntryId ?? null,
  });

  // (a) Hold release: T - holdReleaseMin, unless a booking already uses the table inside the hold.
  for (const h of scoped.holds) {
    const key = alertKeys.hold(h.id);
    if (h.releasedAt) {
      // Keep the info alert around while the hold window is still running.
      if (ms(h.endsAt) > nowMs) holding.add(key);
      continue;
    }
    if (ms(h.endsAt) <= nowMs) continue;
    if (ms(h.startsAt) - rules.holdReleaseMin * MINUTE_MS > nowMs) continue;
    const used = scoped.reservationTables.some((l) => {
      if (l.tableId !== h.tableId) return false;
      const r = scoped.reservations.find((x) => x.id === l.reservationId);
      return !!r && UPCOMING(r) && ms(l.startsAt) < ms(h.endsAt) && ms(l.endsAt) > ms(h.startsAt);
    });
    if (used) continue;
    effects.push({ type: "release_hold", holdId: h.id });
    raise(key, base("hold_released", "info", describeHold(scoped, h), { tableId: h.tableId }));
  }

  // (b) Same-day cutoff: enforced by availability; see onlineBookingStatus() for display. No alert.

  // (c) Late arrival and (d) no-show prompt (escalation REPLACES the late card).
  // A booking from an EARLIER business day is not prompted: the end-of-day
  // close-out (closeOutPastDays, run by the tick before this) marks it a
  // no-show, and any active prompt for it auto-resolves below. That caps the
  // flood after a multi-day clock jump without ever dropping today's prompts.
  const today = businessDateOf(cfg, nowMs);
  /** Bookings with a late / no-show card: it also says when their table is still taken (A1). */
  const bookingCard = new Set<ID>();
  for (const r of scoped.reservations) {
    if (!NOT_HERE_YET(r)) continue;
    if (businessDateOf(cfg, r.startsAt) < today) continue;
    const late = nowMs - ms(r.startsAt) >= rules.lateAlertMin * MINUTE_MS;
    const noShowDue = nowMs - ms(r.startsAt) >= rules.noShowGraceMin * MINUTE_MS;
    // A late card only while the booking's own slot is running; the no-show
    // prompt stays until the host resolves it (arrived / no-show / cancel).
    const fresh = nowMs < ms(r.endsAt);
    const tableId = tablesOf(scoped, r)[0] ?? null;
    if (noShowDue) {
      const key = alertKeys.noShow(r.id);
      bookingCard.add(r.id);
      raise(key, base("no_show_prompt", "critical", describeNoShow(scoped, r, input.now), { reservationId: r.id, tableId }));
    } else if (late) {
      const key = alertKeys.late(r.id);
      if (fresh || known.has(key)) {
        bookingCard.add(r.id);
        const raised = raise(key, base("late_arrival", "warning", describeLate(scoped, r, input.now), { reservationId: r.id, tableId }));
        const guest = guestOf(scoped, r.guestId);
        if (raised && r.smsConsent && guest?.phone) {
          const loc = cfg.location;
          effects.push({
            type: "queue_message",
            key: alertKeys.runningLateMessage(r.id),
            message: {
              locationId,
              channel: "sms",
              kind: "running_late_check",
              to: guest.phone,
              subject: null,
              body:
                `${loc.name}: Hi ${guest.firstName || "there"}, we're holding your table for ${r.partySize} at ` +
                `${formatTime(r.startsAt, loc.timeZone)}. Running late? Reply here or call ${loc.phone}. Manage: ${guestLink(`/r/${r.manageToken}`)}`,
              reservationId: r.id,
              waitlistEntryId: null,
              guestId: guest.id,
            },
          });
        }
      }
    }
  }

  // (f) Upcoming conflict: a booking due within the look-ahead whose table is still taken.
  // A guest who is late (not here) has the late / no-show card instead: one card per booking.
  const seated = scoped.visits.filter((v) => v.status === "seated");
  const horizon = nowMs + rules.conflictLookaheadMin * MINUTE_MS;
  /** Visits named by a conflict card: their over-turn cards are replaced by it. */
  const inConflict = new Set<ID>();
  /** Bookings with a conflict card (no separate "waiting at the stand" card). */
  const conflictFor = new Set<ID>();
  for (const r of scoped.reservations) {
    if (!UPCOMING(r)) continue;
    if (ms(r.startsAt) > horizon || ms(r.endsAt) <= nowMs) continue;
    if (bookingCard.has(r.id)) continue;
    const tables = scoped.reservationTables.filter((l) => l.reservationId === r.id).map((l) => l.tableId);
    if (tables.length === 0) continue;
    const due = ms(r.startsAt) <= nowMs;
    const occupying = seated.filter(
      (v) =>
        v.reservationId !== r.id &&
        v.tableIds.some((t) => tables.includes(t)) &&
        // Planned overlap (seated short), or the party is due and the table is still taken.
        // An over-time party before the booking is the over-turn alert's job (it names this booking).
        (ms(v.expectedEndAt) > ms(r.startsAt) || due),
    );
    if (occupying.length === 0) continue;
    occupying.forEach((v) => inConflict.add(v.id));
    conflictFor.add(r.id);
    raise(
      alertKeys.conflict(r.id),
      base("upcoming_conflict", "warning", describeConflict(scoped, r, occupying, input.now), {
        reservationId: r.id,
        visitId: occupying[0].id,
        tableId: occupying[0].tableIds.find((t) => tables.includes(t)) ?? null,
      }),
    );
  }

  // (e) Over turn: warning only when someone needs the table soon, otherwise info (ambient).
  for (const v of seated) {
    if (nowMs - ms(v.expectedEndAt) < rules.overTurnAlertMin * MINUTE_MS) continue;
    if (inConflict.has(v.id)) continue; // the conflict card already names this table
    const need = tableNeed(scoped, v, nowMs);
    // The late / no-show card of the booking that needs this table already says it is still taken.
    if (need?.type === "reservation" && bookingCard.has(need.reservation.id)) continue;
    const text = describeOverTurn(scoped, v, input.now, need);
    const refs = { visitId: v.id, tableId: v.tableIds[0] ?? null, reservationId: v.reservationId };
    if (need) raise(alertKeys.overTurnNeeded(v.id), base("over_turn", "warning", text, refs));
    else raise(alertKeys.overTurn(v.id), base("over_turn", "info", text, refs));
  }

  // (g) Waitlist: notified and not back within the grace period.
  for (const w of scoped.waitlist) {
    if (w.status !== "notified" || !w.notifiedAt) continue;
    if (nowMs - ms(w.notifiedAt) < rules.waitlistNotifyGraceMin * MINUTE_MS) continue;
    raise(alertKeys.waitlist(w.id), base("waitlist_no_response", "warning", describeWaitlist(scoped, w, input.now), { waitlistEntryId: w.id }));
  }

  // (h) Waiting at the stand (H9): arrived, not seated, for arrivedWaitAlertMin.
  const waitMin = rules.arrivedWaitAlertMin ?? 10;
  for (const r of scoped.reservations) {
    if (r.status !== "arrived" || !r.arrivedAt || conflictFor.has(r.id)) continue;
    if (businessDateOf(cfg, r.startsAt) < today) continue;
    if (nowMs - ms(r.arrivedAt) < waitMin * MINUTE_MS) continue;
    const ready = readyTableFor(scoped, r, input.now);
    raise(
      alertKeys.guestWaiting(r.id),
      base("guest_waiting", "warning", describeGuestWaiting(scoped, r, input.now, ready?.label ?? null), {
        reservationId: r.id,
        tableId: ready?.tableIds[0] ?? tablesOf(scoped, r)[0] ?? null,
      }),
    );
  }

  // (i) Heads-up (A3): a VIP or a guest with an allergy due within 30 min. Replaced by the
  // late card once they are late, and resolved when they arrive.
  for (const r of scoped.reservations) {
    if (!NOT_HERE_YET(r)) continue;
    const start = ms(r.startsAt);
    if (start - nowMs > HEADS_UP_AHEAD_MIN * MINUTE_MS || nowMs - start >= rules.lateAlertMin * MINUTE_MS) continue;
    if (!isVip(scoped, r.guestId) && !allergyOf(scoped, r)) continue;
    raise(
      alertKeys.headsUp(r.id),
      base("heads_up", "warning", describeHeadsUp(scoped, r), { reservationId: r.id, tableId: tablesOf(scoped, r)[0] ?? null }),
    );
  }

  // (j) Smart waitlist (W5): a table free now for the full turn fits a WAITING party.
  // Allocated in join order so two parties are never offered the same table.
  const waiting = scoped.waitlist
    .filter((w) => w.status === "waiting")
    .sort((x, y) => ms(x.joinedAt) - ms(y.joinedAt) || x.id.localeCompare(y.id));
  if (waiting.length > 0) {
    const busy = buildBusy(cfg, scoped, input.now);
    const bufferMs = Math.max(0, rules.bufferMin) * MINUTE_MS;
    // A notified party is on its way: its table is spoken for first, exactly as the
    // waitlist rows allocate it (allocateFits), so the card and the row name the same table.
    const notified = scoped.waitlist
      .filter((w) => w.status === "notified")
      .sort((x, y) => ms(x.joinedAt) - ms(y.joinedAt) || x.id.localeCompare(y.id));
    for (const w of notified) {
      const durationMin = turnMinutes(cfg.turnTimeRules, w.partySize);
      const best = findCandidates(cfg, scoped, {
        partySize: w.partySize,
        startsAt: input.now,
        durationMin,
        source: "staff",
        now: input.now,
        allowShort: false,
        busy,
      })[0];
      if (best) addBusy(busy, best.tableIds, nowMs, nowMs + durationMin * MINUTE_MS + bufferMs);
    }
    for (const w of waiting) {
      const durationMin = turnMinutes(cfg.turnTimeRules, w.partySize);
      const fits = findCandidates(cfg, scoped, {
        partySize: w.partySize,
        startsAt: input.now,
        durationMin,
        source: "staff",
        now: input.now,
        allowShort: false,
        busy,
      });
      // Keep the table already suggested while it still fits (no churn of cards).
      const shown = scoped.alerts.find(
        (a) => a.kind === "waitlist_fit" && a.status === "active" && a.waitlistEntryId === w.id,
      );
      const best = (shown && fits.find((c) => c.tableIds[0] === shown.tableId)) || fits[0];
      if (!best) continue;
      addBusy(busy, best.tableIds, nowMs, nowMs + durationMin * MINUTE_MS + bufferMs);
      raise(
        alertKeys.waitlistFit(w.id, best.tableIds),
        base("waitlist_fit", "warning", describeWaitlistFit(scoped, w, best.label, input.now), {
          waitlistEntryId: w.id,
          tableId: best.tableIds[0],
        }),
      );
    }
  }

  // Auto-resolve: active engine alerts whose condition has cleared (seated, arrived, cancelled, finished, moved, ...).
  for (const a of scoped.alerts) {
    if (a.status !== "active" || !ENGINE_ALERT_KINDS.includes(a.kind)) continue;
    if (holding.has(a.key) || known.get(a.key) !== "active") continue;
    known.set(a.key, "resolved");
    effects.push({ type: "resolve_alert", key: a.key });
  }
  return effects;
}
