/**
 * Pure helpers for the waitlist panel, the walk-in sheet and the guest status page.
 * No React, no I/O: everything takes "now" (demo clock, ms) as an argument.
 */
import { addBusy, buildBusy, findCandidates, turnMinutes } from "@/lib/domain";
import { MINUTE_MS, formatDuration, formatTime, localDateOf, ms } from "@/lib/domain/time";
import type {
  EngineState,
  ID,
  LocationConfig,
  PublicWaitlistStatus,
  TableCandidate,
  WaitlistEntry,
} from "@/lib/domain/types";

// ---------------------------------------------------------------- elapsed / quotes

/** Whole minutes from `fromIso` to now (never negative). */
export function minutesSince(fromIso: string | null | undefined, nowMs: number): number {
  if (!fromIso) return 0;
  return Math.max(0, Math.floor((nowMs - ms(fromIso)) / MINUTE_MS));
}

// ---------------------------------------------------------------- quote formatting (one formatter)

/** Above this a quote is not printed as minutes anywhere (staff or guest). */
export const QUOTE_CAP_MIN = 120;

/** Staff surfaces (walk-in sheet, waitlist rail) when the quote is capped. */
export const STAFF_CAPPED_TEXT = "Over 2 hours. Ask the guest to call or check back.";
/** Guest /w hero when the quote is capped, with a calm follow-up line. */
export const GUEST_CAPPED_TEXT = "More than 2 hours";
export const GUEST_CAPPED_NOTE = "We'll keep your place. Check back with the host any time.";

/** "45 min", "2 h", "3 h 50 min". Never raw minutes above 60. */
export function durationText(min: number): string {
  return formatDuration(min);
}

export interface QuoteView {
  /** "20–30 min", "1 h 10 min – 1 h 25 min", "About 2 hours", "Now", or "Over 2 hours" when capped. */
  text: string;
  /** Too long to quote as a number: show the capped copy instead. */
  capped: boolean;
}

/** "About 2 hours" when both ends sit within 15 min of the same whole hour (1 h or more); else null. */
function aboutHours(low: number, high: number): number | null {
  if (high < 45) return null;
  const h = Math.round((low + high) / 2 / 60);
  if (h < 1) return null;
  return Math.abs(low - h * 60) <= 15 && Math.abs(high - h * 60) <= 15 ? h : null;
}

/**
 * THE quote formatter: walk-in sheet, waitlist rail, toasts and the guest /w page all use it.
 * `capped` (optional, from the server quote) or a range past 2 hours gives `capped: true`.
 */
export function formatQuote(lowIn: number, highIn: number, opts?: { capped?: boolean }): QuoteView {
  const low = Math.max(0, Math.round(lowIn));
  const high = Math.max(low, Math.round(highIn));
  if (!opts?.capped && high <= 0) return { text: "Now", capped: false };
  const about = aboutHours(low, high);
  const capped = !!opts?.capped || low >= QUOTE_CAP_MIN || (high > QUOTE_CAP_MIN && !(about !== null && about <= 2));
  if (capped) return { text: "Over 2 hours", capped: true };
  if (low === high) return { text: durationText(low), capped: false };
  if (about !== null) return { text: `About ${about} ${about === 1 ? "hour" : "hours"}`, capped: false };
  if (high < 60) return { text: `${low}–${high} min`, capped: false };
  return { text: `${durationText(low)} – ${durationText(high)}`, capped: false };
}

/** Plain text of a quote ("20–30 min", "now", "Over 2 hours"). Kept for existing callers. */
export function quoteRangeText(low: number, high: number): string {
  const q = formatQuote(low, high);
  return q.text === "Now" ? "now" : q.text;
}

/** "18 min", "1 h 05 m" (compact, for the waited line). */
export function shortDuration(min: number): string {
  return min < 60 ? `${min} min` : formatDuration(min);
}

export interface WaitedInfo {
  waitedMin: number;
  /** Waited longer than the high end of the stored quote. */
  overQuote: boolean;
  /**
   * W7: inside the quote, what is left of it ("quoted 20–30 · ~8–18 left"), so the
   * host and the guest page (which counts down) say the same thing. Past the
   * quote, or for a quote with nothing to count down: "waited 35 min · quoted 20–30".
   */
  text: string;
}

/** The panel's waited line. Uses the STORED quote (the promise), never the live estimate. */
export function waitedInfo(
  entry: Pick<WaitlistEntry, "joinedAt" | "quotedMinLow" | "quotedMinHigh">,
  nowMs: number,
): WaitedInfo {
  const waitedMin = minutesSince(entry.joinedAt, nowMs);
  const overQuote = waitedMin > entry.quotedMinHigh;
  const q = formatQuote(entry.quotedMinLow, entry.quotedMinHigh);
  const quoted =
    entry.quotedMinHigh <= 0
      ? "quoted now"
      : q.capped
        ? "quoted 2 h+"
        : entry.quotedMinHigh < 60 && entry.quotedMinLow !== entry.quotedMinHigh
          ? `quoted ${entry.quotedMinLow}–${entry.quotedMinHigh}`
          : entry.quotedMinHigh < 60
            ? `quoted ${entry.quotedMinLow}`
            : `quoted ${q.text.replace(/^About /, "about ")}`;
  const lowLeft = Math.max(0, entry.quotedMinLow - waitedMin);
  const highLeft = entry.quotedMinHigh - waitedMin;
  if (!overQuote && !q.capped && entry.quotedMinHigh > 0 && highLeft > 0) {
    const left = lowLeft > 0 && lowLeft !== highLeft ? `~${lowLeft}–${highLeft} left` : `~${highLeft} min left`;
    return { waitedMin, overQuote, text: `${quoted} · ${left}` };
  }
  return { waitedMin, overQuote, text: `waited ${shortDuration(waitedMin)} · ${quoted}` };
}

export interface GraceInfo {
  sinceMin: number;
  graceMin: number;
  /** Minutes still left in the grace window (0 when over). */
  leftMin: number;
  expired: boolean;
  /** W8: past twice the reply window; the party has most likely walked away. */
  walkedAway: boolean;
  /** "4 of 10 min" / "Grace over · 3 min late" */
  text: string;
}

/** Countdown after "table ready" against bookingRules.waitlistNotifyGraceMin. */
export function graceInfo(notifiedAt: string | null, nowMs: number, graceMin: number): GraceInfo {
  const sinceMin = minutesSince(notifiedAt, nowMs);
  const leftMin = Math.max(0, graceMin - sinceMin);
  const expired = sinceMin >= graceMin;
  const text = expired
    ? sinceMin > graceMin
      ? `Grace over · ${sinceMin - graceMin} min late`
      : "Grace over"
    : `${sinceMin} of ${graceMin} min`;
  const walkedAway = graceMin > 0 && sinceMin >= 2 * graceMin;
  return { sinceMin, graceMin, leftMin, expired, walkedAway, text };
}

// ---------------------------------------------------------------- ordering

const ACTIVE = (w: WaitlistEntry) => w.status === "waiting" || w.status === "notified";

/** Join order (the live queue): oldest first, id as a tie-breaker. */
export function byJoinOrder(a: WaitlistEntry, b: WaitlistEntry): number {
  return ms(a.joinedAt) - ms(b.joinedAt) || a.id.localeCompare(b.id, "en", { numeric: true });
}

export interface SplitWaitlist {
  /** waiting + notified, join order. */
  active: WaitlistEntry[];
  /** id -> 1-based position in the active queue. */
  positions: Map<ID, number>;
  /** seated + left today (location date), most recent first. */
  done: WaitlistEntry[];
}

/** Split one location's waitlist into the live queue and "Done tonight". */
export function splitWaitlist(
  entries: readonly WaitlistEntry[],
  locationId: ID,
  today: string,
  timeZone: string,
): SplitWaitlist {
  const mine = entries.filter((w) => w.locationId === locationId);
  const active = mine.filter(ACTIVE).sort(byJoinOrder);
  const positions = new Map<ID, number>();
  active.forEach((w, i) => positions.set(w.id, i + 1));
  const doneAt = (w: WaitlistEntry) => ms(w.seatedAt ?? w.leftAt ?? w.joinedAt);
  const done = mine
    .filter((w) => !ACTIVE(w) && localDateOf(w.joinedAt, timeZone) === today)
    .sort((a, b) => doneAt(b) - doneAt(a) || b.id.localeCompare(a.id, "en", { numeric: true }));
  return { active, positions, done };
}

// ---------------------------------------------------------------- "a table fits now"

/**
 * Which active entries a table fits for a FULL turn right now, allocated in queue order so two
 * parties are never promised the same table. Notified parties claim first (they are on their way),
 * then waiting parties in join order. Runs the same pure engine the server uses.
 */
export function allocateFits(
  cfg: LocationConfig,
  state: EngineState,
  queue: readonly WaitlistEntry[],
  nowIso: string,
): Map<ID, TableCandidate> {
  const out = new Map<ID, TableCandidate>();
  if (queue.length === 0) return out;
  const busy = buildBusy(cfg, state, nowIso);
  const start = ms(nowIso);
  const bufferMs = Math.max(0, cfg.bookingRules.bufferMin) * MINUTE_MS;
  const ordered = [...queue.filter((w) => w.status === "notified"), ...queue.filter((w) => w.status === "waiting")];
  for (const entry of ordered) {
    const durationMin = turnMinutes(cfg.turnTimeRules, entry.partySize);
    const best = findCandidates(cfg, state, {
      partySize: entry.partySize,
      startsAt: nowIso,
      durationMin,
      source: "staff",
      now: nowIso,
      allowShort: false,
      busy,
    })[0];
    if (!best) continue;
    out.set(entry.id, best);
    addBusy(busy, best.tableIds, start, start + durationMin * MINUTE_MS + bufferMs);
  }
  return out;
}

// ---------------------------------------------------------------- walk-in / seat result

export type SeatResult =
  | { kind: "fits"; best: TableCandidate; alternatives: TableCandidate[] }
  | { kind: "short"; short: TableCandidate[] }
  | { kind: "none" };

/**
 * Classify /api/tables/suggest output for a party that wants to sit NOW.
 * - fits: a table is free for the full turn (best + up to 2 alternatives)
 * - short: only tables free now but needed before the turn ends (longest stay first, max 3)
 * - none: nothing at all
 */
export function classifySeatResult(s: { candidates: TableCandidate[]; all: TableCandidate[] } | undefined): SeatResult {
  if (!s) return { kind: "none" };
  const full = s.candidates.filter((c) => c.fitsFullTurn);
  if (full.length > 0) return { kind: "fits", best: full[0], alternatives: full.slice(1, 3) };
  const short = s.all
    .filter((c) => !c.fitsFullTurn && (c.minutesAvailable ?? 0) > 0)
    .sort((a, b) => (b.minutesAvailable ?? 0) - (a.minutesAvailable ?? 0) || a.label.localeCompare(b.label, "en", { numeric: true }))
    .slice(0, 3);
  if (short.length > 0) return { kind: "short", short };
  return { kind: "none" };
}

/**
 * W2: a short table that is within `nearFitMin` of a full turn is a NEAR FIT, offered as the
 * primary "Seat at T6 · finish by 8:00" (a fine-dining host seats that party). 0 turns it off.
 */
export function isNearFit(c: Pick<TableCandidate, "fitsFullTurn" | "minutesAvailable">, turnMin: number, nearFitMin: number): boolean {
  if (c.fitsFullTurn || nearFitMin <= 0 || c.minutesAvailable === null) return false;
  return c.minutesAvailable > 0 && turnMin - c.minutesAvailable <= nearFitMin;
}

/** The time a short stay must end by: the next booking minus the reset buffer. */
export function finishByMs(c: Pick<TableCandidate, "freeUntil">, bufferMin: number): number | null {
  return c.freeUntil ? ms(c.freeUntil) - Math.max(0, bufferMin) * MINUTE_MS : null;
}

/** "Walk-in · 2 · T6": the default name of a walk-in, so two walk-ins can be told apart (H12). */
export function walkInDefaultName(partySize: number, tableLabel: string): string {
  return `Walk-in · ${partySize} · ${tableLabel}`;
}

/** Stable key for a candidate (its table set). */
export function candidateKey(c: Pick<TableCandidate, "tableIds">): string {
  return [...c.tableIds].sort().join("+");
}

/** "Exact fit · Free until 8:00 PM" from a full-turn candidate. */
export function reasonLine(c: TableCandidate): string {
  return c.reasons.filter((r) => r !== "Assigned table").slice(0, 2).join(" · ");
}

/** "T7 is booked at 6:30 PM · they'd have 50 min of a 2 h turn" for a short candidate. */
export function shortLine(c: TableCandidate, timeZone: string, turnMin: number): string {
  const at = c.freeUntil ? formatTime(c.freeUntil, timeZone) : "later";
  const have = c.minutesAvailable ?? 0;
  return `${c.label} is booked at ${at} · they'd have ${shortDuration(have)} of a ${formatDuration(turnMin)} turn`;
}

/** "until 8:00 PM" / "rest of the night" for an alternative chip. */
export function untilText(c: TableCandidate, timeZone: string): string {
  return c.freeUntil ? `until ${formatTime(c.freeUntil, timeZone)}` : "rest of the night";
}

// ---------------------------------------------------------------- host quote adjust

/**
 * The quote the host will tell a NEW party: the live estimate shifted by the host's
 * -5 / +5 adjustment. Never negative; high never below low.
 */
export function adjustedQuote(liveLow: number, liveHigh: number, offset: number): { low: number; high: number } {
  const low = Math.max(0, liveLow + offset);
  const high = Math.max(low, liveHigh + offset);
  return { low, high };
}

// ---------------------------------------------------------------- guest page (/w)

/** Above this the guest page stops printing minutes (no multi-hour numbers for guests). */
export const GUEST_MAX_RANGE_MIN = QUOTE_CAP_MIN;

export const RUNNING_LONG_TEXT = "Running longer than we first quoted. Please check with the host.";

export interface GuestWaitView {
  /** "About 10–20 min" / "Any moment now" (from the STORED quote, counted down). */
  rangeText: string;
  /** "Estimated seating around 7:40 PM" only when the live estimate is inside the promise. */
  estimateText: string | null;
  /** Show the calm "running longer" line. */
  runningLong: boolean;
  /** The remaining quote is past 2 hours: rangeText is GUEST_CAPPED_TEXT; show GUEST_CAPPED_NOTE. */
  capped: boolean;
}

/**
 * QUOTE RULE (Boss): the stored quote is the promise shown to the guest. It counts down from
 * the time they joined. The live estimate only adds "Estimated seating around ..." when it lands
 * inside the promised window, or the calm "running longer" line when it lands after it.
 * A multi-hour live number is never shown.
 */
export function guestWaitView(
  st: Pick<PublicWaitlistStatus, "joinedAt" | "quotedMinLow" | "quotedMinHigh" | "estimatedSeatAt" | "location">,
  nowMs: number,
): GuestWaitView {
  const elapsed = minutesSince(st.joinedAt, nowMs);
  // Counted down in 5-minute steps so the text (and the screen reader) changes calmly.
  const remLow = Math.max(0, Math.floor((st.quotedMinLow - elapsed) / 5) * 5);
  const remHigh = Math.max(0, Math.ceil((st.quotedMinHigh - elapsed) / 5) * 5);
  const q = formatQuote(remLow, remHigh);
  const rangeText =
    remHigh <= 0
      ? "Any moment now"
      : q.capped
        ? GUEST_CAPPED_TEXT
        : q.text.startsWith("About ")
          ? q.text
          : `About ${q.text}`;
  const joined = ms(st.joinedAt);
  const promiseLow = joined + st.quotedMinLow * MINUTE_MS;
  const promiseHigh = joined + st.quotedMinHigh * MINUTE_MS;
  let estimateText: string | null = null;
  let runningLong = nowMs > promiseHigh;
  if (st.estimatedSeatAt) {
    const live = ms(st.estimatedSeatAt);
    if (live > promiseHigh) runningLong = true;
    else if (live >= promiseLow && live >= nowMs && !runningLong) {
      estimateText = `Estimated seating around ${formatTime(live, st.location.timeZone)}`;
    }
  }
  return { rangeText, estimateText, runningLong, capped: remHigh > 0 && q.capped };
}

/** "3 parties ahead of you. About 10–20 min." for the polite live region. */
export function guestAnnouncement(partiesAhead: number, rangeText: string): string {
  const ahead =
    partiesAhead === 0 ? "You're next." : `${partiesAhead} ${partiesAhead === 1 ? "party" : "parties"} ahead of you.`;
  return `${ahead} ${rangeText}.`;
}

export type LeftCopy = { heading: string; body: string };

/** /w copy for the "left" state by leftReason (guest-flow.md §5). */
export function leftCopy(reason: PublicWaitlistStatus["leftReason"]): LeftCopy {
  if (reason === "guest_cancelled") {
    return {
      heading: "You've left the waitlist",
      body: "Thank you for letting us know. We hope to see you another time.",
    };
  }
  if (reason === "no_response") {
    return {
      heading: "We released your spot",
      body: "We couldn't reach you in time, so we gave the table to the next party. Please see the host if you're nearby.",
    };
  }
  return {
    heading: "You're no longer on the waitlist",
    body: "Please see the host if you think this is a mistake.",
  };
}
