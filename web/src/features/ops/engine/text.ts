/**
 * Plain-language alert text, shared by the rule engine (stored title/body) and
 * the UI (live title/body that keeps the minute counts current). PURE.
 *
 * Every title is a sentence a host could say out loud, with the party size and
 * the table in it (docs/design/host-admin.md section 4).
 */
import { formatMoney } from "@/lib/domain/payment";
import { findCandidates, tableLabelOf } from "@/lib/domain/scoring";
import { MINUTE_MS, formatDuration, formatTime, ms } from "@/lib/domain/time";
import type {
  Alert,
  AlertKind,
  BookingRules,
  Guest,
  ID,
  ISODateTime,
  Reservation,
  TableHold,
  Visit,
  WaitlistEntry,
} from "@/lib/domain/types";
import type { RuleInput } from "./types";

export interface AlertText {
  title: string;
  body: string;
}

type Ctx = Pick<RuleInput, "config" | "guests" | "reservations" | "reservationTables" | "visits" | "waitlist" | "holds">;

const tz = (c: Ctx) => c.config.location.timeZone;
const minutesBetween = (from: ISODateTime | number, to: ISODateTime | number) =>
  Math.floor((ms(to) - ms(from)) / MINUTE_MS);

export function guestOf(c: Ctx, id: ID | null | undefined): Guest | null {
  if (!id || !c.guests) return null;
  return c.guests.find((g) => g.id === id) ?? null;
}

/** "Clark" (last name, as hosts say it), else first name, else "Party of 2". */
export function reservationName(c: Ctx, r: Pick<Reservation, "guestId" | "partySize">): string {
  const g = guestOf(c, r.guestId);
  const name = g?.lastName?.trim() || g?.firstName?.trim();
  return name || `Party of ${r.partySize}`;
}

export function isVip(c: Ctx, guestId: ID | null | undefined): boolean {
  return !!guestOf(c, guestId)?.tags.some((t) => t.toLowerCase() === "vip");
}

/** Who is sitting there: guest last name, else the stored visit name ("Walk-in"). */
export function visitName(c: Ctx, v: Visit): string {
  const g = guestOf(c, v.guestId);
  return g?.lastName?.trim() || g?.firstName?.trim() || v.name || "Walk-in";
}

export function tablesOf(c: Ctx, r: Reservation): ID[] {
  const locked = c.reservationTables.filter((l) => l.reservationId === r.id).map((l) => l.tableId);
  return locked.length ? locked : r.tableIds;
}

export function tableText(c: Ctx, ids: readonly ID[]): string {
  return ids.length ? tableLabelOf(c.config, ids) : "no table";
}

/** "Clark · 4" (name and party size, the way the title starts), or "Party of 4" when unnamed. */
export function whoLine(c: Ctx, r: Pick<Reservation, "guestId" | "partySize">): string {
  const g = guestOf(c, r.guestId);
  const name = g?.lastName?.trim() || g?.firstName?.trim();
  return name ? `${name} · ${r.partySize}` : `Party of ${r.partySize}`;
}

/** "6:30" (no AM/PM: titles are short and the evening is obvious). */
const clock = (c: Ctx, t: ISODateTime | number) => formatTime(t, tz(c)).replace(/ [AP]M$/, "");

function partyLine(c: Ctx, r: Reservation): string {
  return `Party of ${r.partySize} · ${tableText(c, tablesOf(c, r))} · ${formatTime(r.startsAt, tz(c))}`;
}

// ------------------------------------------------------------------ describers

/** " T2 is still seated (Kim)." when a party still sits on the booking's tables, else "". */
function stillSeated(c: Ctx, r: Reservation): string {
  const mine = tablesOf(c, r);
  const occupying = c.visits.filter(
    (v) => v.status === "seated" && v.reservationId !== r.id && v.tableIds.some((t) => mine.includes(t)),
  );
  if (occupying.length === 0) return "";
  const tables = tableText(c, [...new Set(occupying.flatMap((v) => v.tableIds))].filter((id) => mine.includes(id)));
  return ` ${tables} is still seated (${occupying.map((v) => visitName(c, v)).join(", ")}).`;
}

export function describeLate(c: Ctx, r: Reservation, now: ISODateTime): AlertText {
  const rules = c.config.bookingRules;
  const late = Math.max(0, minutesBetween(r.startsAt, now));
  const noShowAt = formatTime(ms(r.startsAt) + rules.noShowGraceMin * MINUTE_MS, tz(c));
  return {
    title: `${whoLine(c, r)} · ${late} min late`,
    body: `${partyLine(c, r)}. No-show option at ${noShowAt}.${stillSeated(c, r)}`,
  };
}

export function noShowFeeLine(r: Reservation): string {
  const p = r.payment;
  if (p.kind === "card_hold" && p.status === "card_saved") {
    return `Card on file. ${formatMoney(p.amountCents)} fee only if a manager charges it.`;
  }
  if (p.kind === "deposit" && p.status === "deposit_paid") {
    return `Deposit of ${formatMoney(p.amountCents)} paid.`;
  }
  return "No card on file.";
}

export function describeNoShow(c: Ctx, r: Reservation, now: ISODateTime): AlertText {
  const late = Math.max(0, minutesBetween(r.startsAt, now));
  return {
    title: `${whoLine(c, r)} · ${late} min late. No-show?`,
    body: `${partyLine(c, r)}. ${noShowFeeLine(r)}${stillSeated(c, r)}`,
  };
}

export type TableNeed =
  | { type: "reservation"; reservation: Reservation; at: ISODateTime; tableId: ID }
  | { type: "waitlist"; entry: WaitlistEntry };

export function describeOverTurn(c: Ctx, v: Visit, now: ISODateTime, need: TableNeed | null): AlertText {
  const over = Math.max(0, minutesBetween(v.expectedEndAt, now));
  const table = tableText(c, v.tableIds);
  let tail: string;
  if (need?.type === "reservation") {
    const r = need.reservation;
    tail = `${reservationName(c, r)} (${r.partySize}) due ${clock(c, need.at)}`;
  } else if (need?.type === "waitlist") {
    tail = `${need.entry.name} (${need.entry.partySize}) waiting for it`;
  } else {
    tail = "nothing waiting";
  }
  return {
    title: `${table} · ${over} min over · ${tail}`,
    body: `${visitName(c, v)}, party of ${v.partySize} · seated ${formatTime(v.seatedAt, tz(c))} · turn ended ${formatTime(v.expectedEndAt, tz(c))}.`,
  };
}

export function describeConflict(c: Ctx, r: Reservation, occupying: Visit[], now: ISODateTime): AlertText {
  const tables = tableText(c, [...new Set(occupying.flatMap((v) => v.tableIds))].filter((id) => tablesOf(c, r).includes(id)));
  const who = occupying.map((v) => visitName(c, v)).join(", ");
  const vip = isVip(c, r.guestId) ? "VIP · " : "";
  const due = ms(r.startsAt) <= ms(now) ? `was due ${clock(c, r.startsAt)}` : `due ${clock(c, r.startsAt)}`;
  const ends = occupying
    .map((v) => `${visitName(c, v)}'s turn ${ms(v.expectedEndAt) <= ms(now) ? "ended" : "ends"} ${formatTime(v.expectedEndAt, tz(c))}`)
    .join("; ");
  return {
    title: `${tables} still seated · ${reservationName(c, r)} (${vip}${r.partySize}) ${due}`,
    body: `${who} on ${tables}. Booked on ${tableText(c, tablesOf(c, r))}. ${ends}. Clear ${tables} or seat them elsewhere from the floor.`,
  };
}

export function describeWaitlist(c: Ctx, w: WaitlistEntry, now: ISODateTime): AlertText {
  const since = w.notifiedAt ? Math.max(0, minutesBetween(w.notifiedAt, now)) : 0;
  return {
    title: `${w.name} · ${w.partySize} · no reply ${since} min`,
    body: `Told their table was ready at ${w.notifiedAt ? formatTime(w.notifiedAt, tz(c)) : "–"}.${
      walkedAway(c, w, now) ? " Twice the reply window has passed: they have probably walked away." : ""
    }`,
  };
}

export function describeHold(c: Ctx, h: TableHold): AlertText {
  const rules = c.config.bookingRules;
  return {
    title: `${tableText(c, [h.tableId])} released for online booking`,
    body: `${h.reason || "Hold"} · ${formatTime(h.startsAt, tz(c))} – ${formatTime(h.endsAt, tz(c))}. Unused ${formatDuration(rules.holdReleaseMin)} before it started, so guests can now book it.`,
  };
}

/** A notified guest past twice the reply window (W8): offer "Remove · walked away" first. */
export function walkedAway(c: Ctx, w: WaitlistEntry, now: ISODateTime): boolean {
  if (w.status !== "notified" || !w.notifiedAt) return false;
  return minutesBetween(w.notifiedAt, now) >= 2 * c.config.bookingRules.waitlistNotifyGraceMin;
}

/**
 * The table an arrived party can sit at right now for the full turn: their own table
 * first when it is free, else the engine's best. null when nothing fits.
 */
export function readyTableFor(c: Ctx, r: Reservation, now: ISODateTime): { label: string; tableIds: ID[] } | null {
  const best = findCandidates(c.config, c, {
    partySize: r.partySize,
    startsAt: now,
    durationMin: r.durationMin,
    source: "staff",
    now,
    allowShort: false,
    ignoreReservationId: r.id,
    assignedTableIds: tablesOf(c, r),
  })[0];
  return best ? { label: best.label, tableIds: best.tableIds } : null;
}

/** H9: "Nguyen · 2 · waiting 15 min. T3 is ready." (or "No table is free yet."). */
export function describeGuestWaiting(c: Ctx, r: Reservation, now: ISODateTime, readyLabel: string | null): AlertText {
  const since = r.arrivedAt ? Math.max(0, minutesBetween(r.arrivedAt, now)) : 0;
  return {
    title: `${whoLine(c, r)} · waiting ${since} min. ${readyLabel ? `${readyLabel} is ready.` : "No table is free yet."}`,
    body: `Arrived ${r.arrivedAt ? formatTime(r.arrivedAt, tz(c)) : "–"} for ${formatTime(r.startsAt, tz(c))}.${
      readyLabel ? "" : " Offer a drink and check the floor."
    }`,
  };
}

/** The guest's allergy in words ("Shellfish allergy"), from the booking or their tags. */
export function allergyOf(c: Ctx, r: Reservation): string | null {
  const d = (r.dietary ?? "").trim();
  if (d) return /allerg/i.test(d) ? d : `${d.charAt(0).toUpperCase()}${d.slice(1)}`;
  const tag = guestOf(c, r.guestId)?.tags.find((t) => /^allergy/i.test(t));
  if (!tag) return null;
  const what = tag.replace(/^allergy\s*:?\s*/i, "").trim();
  return what ? `${what.charAt(0).toUpperCase()}${what.slice(1)} allergy` : "Allergy";
}

/** A3: "Lopez · 4 · 6:30 · shellfish allergy" / "Martin · VIP · 2 · 7:30". */
export function describeHeadsUp(c: Ctx, r: Reservation): AlertText {
  const g = guestOf(c, r.guestId);
  const name = g?.lastName?.trim() || g?.firstName?.trim() || "Party";
  const vip = isVip(c, r.guestId);
  const allergy = allergyOf(c, r);
  const parts = [name, ...(vip ? ["VIP"] : []), String(r.partySize), clock(c, r.startsAt)];
  const table = tableText(c, tablesOf(c, r));
  const notes = [r.occasion && r.occasion !== "none" ? `Occasion: ${r.occasion.replace(/_/g, " ")}.` : "", r.notes.trim()]
    .filter(Boolean)
    .join(" ");
  return {
    title: `${parts.join(" · ")}${allergy ? ` · ${allergy.toLowerCase()}` : ""}`,
    body: `${table}.${allergy ? " Tell the kitchen before they sit." : ""}${vip ? " Greet by name." : ""}${notes ? ` ${notes}` : ""}`,
  };
}

/** W5: "T6 fits Harper (2). Notify?" */
export function describeWaitlistFit(c: Ctx, w: WaitlistEntry, tableLabel: string, now: ISODateTime): AlertText {
  const waited = Math.max(0, minutesBetween(w.joinedAt, now));
  return {
    title: `${tableLabel} fits ${w.name} (${w.partySize}). Notify?`,
    body: `Waited ${waited} min · quoted ${w.quotedMinLow}–${w.quotedMinHigh}. ${tableLabel} is free for their full turn.`,
  };
}

// ------------------------------------------------------------------ live text

/**
 * The current title/body for an alert (minute counts move with the clock).
 * Falls back to the stored text when the related rows are gone.
 */
export function liveAlertText(alert: Alert, c: Ctx, now: ISODateTime, need?: TableNeed | null): AlertText {
  const stored = { title: alert.title, body: alert.body };
  if (alert.status !== "active") return stored;
  const r = alert.reservationId ? c.reservations.find((x) => x.id === alert.reservationId) : undefined;
  const v = alert.visitId ? c.visits.find((x) => x.id === alert.visitId) : undefined;
  const w = alert.waitlistEntryId ? c.waitlist.find((x) => x.id === alert.waitlistEntryId) : undefined;
  switch (alert.kind) {
    case "late_arrival":
      return r ? describeLate(c, r, now) : stored;
    case "no_show_prompt":
      return r ? describeNoShow(c, r, now) : stored;
    case "over_turn":
      return v && v.status === "seated" ? describeOverTurn(c, v, now, need === undefined ? null : need) : stored;
    case "upcoming_conflict": {
      if (!r) return stored;
      const occupying = c.visits.filter(
        (x) => x.status === "seated" && x.reservationId !== r.id && x.tableIds.some((t) => tablesOf(c, r).includes(t)),
      );
      return occupying.length ? describeConflict(c, r, occupying, now) : stored;
    }
    case "waitlist_no_response":
      return w ? describeWaitlist(c, w, now) : stored;
    case "guest_waiting":
      return r ? describeGuestWaiting(c, r, now, readyTableFor(c, r, now)?.label ?? null) : stored;
    default:
      return stored;
  }
}

/** Small secondary line naming the rule and where to change it. */
export function ruleHint(kind: AlertKind, rules: BookingRules): string {
  const where = "Admin › Booking rules";
  switch (kind) {
    case "late_arrival":
      return `Late after ${rules.lateAlertMin} min · ${where}`;
    case "no_show_prompt":
      return `No-show prompt after ${rules.noShowGraceMin} min · ${where}`;
    case "over_turn":
      return `Over turn after +${rules.overTurnAlertMin} min · ${where}`;
    case "upcoming_conflict":
      return `Looks ${rules.conflictLookaheadMin} min ahead · ${where}`;
    case "waitlist_no_response":
      return `Reply window ${rules.waitlistNotifyGraceMin} min · ${where}`;
    case "hold_released":
      return `Released ${formatDuration(rules.holdReleaseMin)} before the hold · ${where}`;
    case "guest_waiting":
      return `Waiting after ${rules.arrivedWaitAlertMin ?? 10} min · ${where}`;
    case "heads_up":
      return `VIP and allergy heads-up ${HEADS_UP_AHEAD_MIN} min ahead`;
    case "waitlist_fit":
      return "Full turn free now · Waitlist";
  }
}

/** VIP / allergy heads-up this long before the booking. */
export const HEADS_UP_AHEAD_MIN = 30;

/** Plain words for each alert kind (lists, filters, audit). */
export const ALERT_KIND_LABEL: Record<AlertKind, string> = {
  late_arrival: "Late arrival",
  no_show_prompt: "No-show check",
  over_turn: "Over turn",
  upcoming_conflict: "Table conflict",
  hold_released: "Hold released",
  waitlist_no_response: "Waitlist no reply",
  guest_waiting: "Waiting at the stand",
  heads_up: "Heads-up",
  waitlist_fit: "Table for the waitlist",
};

/**
 * When the alert starts to hurt someone (used to sort cards: soonest first).
 * Epoch ms; falls back to the alert's creation time.
 */
export function consequenceAt(alert: Alert, c: Ctx, now: ISODateTime): number {
  const rules = c.config.bookingRules;
  const r = alert.reservationId ? c.reservations.find((x) => x.id === alert.reservationId) : undefined;
  const w = alert.waitlistEntryId ? c.waitlist.find((x) => x.id === alert.waitlistEntryId) : undefined;
  switch (alert.kind) {
    case "late_arrival":
      return r ? ms(r.startsAt) + rules.noShowGraceMin * MINUTE_MS : ms(alert.createdAt);
    case "no_show_prompt":
      return r ? ms(r.startsAt) : ms(alert.createdAt);
    case "upcoming_conflict":
      return r ? ms(r.startsAt) : ms(alert.createdAt);
    case "waitlist_no_response":
      return w?.notifiedAt ? ms(w.notifiedAt) + rules.waitlistNotifyGraceMin * MINUTE_MS : ms(alert.createdAt);
    case "over_turn":
      return ms(now);
    case "guest_waiting":
      return r?.arrivedAt ? ms(r.arrivedAt) : ms(alert.createdAt);
    case "heads_up":
      return r ? ms(r.startsAt) : ms(alert.createdAt);
    default:
      return ms(alert.createdAt);
  }
}

const SEVERITY_RANK = { critical: 0, warning: 1, info: 2 } as const;

/** critical > warning > info, then soonest consequence, then oldest first. */
export function sortAlerts(alerts: Alert[], c: Ctx, now: ISODateTime): Alert[] {
  return [...alerts].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      consequenceAt(a, c, now) - consequenceAt(b, c, now) ||
      ms(a.createdAt) - ms(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}
