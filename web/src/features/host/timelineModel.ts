/**
 * Timeline geometry + blocks. PURE (pass `nowMs` in; never Date.now()).
 * Rows = tables, x = time across the day's service periods.
 */
import { MINUTE_MS, formatTime, localDateOf, localTimeOf, ms, periodRunsOn, timeToMinutes, zonedToUtc } from "@/lib/domain/time";
import { minutesLate } from "@/lib/domain/status";
import type { ID, LocalDate, ServicePeriod, StaffSnapshot } from "@/lib/domain/types";
import { guestById, tableLabel } from "@/lib/client/selectors";
import { guestName } from "@/lib/client/format";
import type { StatusKind, StatusRole } from "@/components/ui/StatusPill";
import { STATUS_META } from "@/components/ui/StatusPill";
import { spokenDuration, surname } from "./format";

export interface TimelineRange {
  startMs: number;
  endMs: number;
  /** No service period runs on this date (range is a 5 PM - 11 PM placeholder). */
  closed: boolean;
}

const HOUR = 60 * MINUTE_MS;

function floorHour(t: number, tz: string): number {
  const m = timeToMinutes(localTimeOf(t, tz)) % 60;
  return t - m * MINUTE_MS - (t % MINUTE_MS);
}
function ceilHour(t: number, tz: string): number {
  const f = floorHour(t, tz);
  return f === t ? t : f + HOUR;
}

/**
 * From the earliest opening to the latest closing of the periods that run on `date`,
 * widened (to whole local hours) to include every block passed in `extra`.
 */
export function timelineRange(
  periods: readonly ServicePeriod[],
  date: LocalDate,
  tz: string,
  extra: readonly { startMs: number; endMs: number }[] = [],
): TimelineRange {
  let start = Infinity;
  let end = -Infinity;
  for (const p of periods) {
    if (!periodRunsOn(p, date)) continue;
    const s = ms(zonedToUtc(date, p.opensAt, tz));
    const e = ms(zonedToUtc(date, p.closesAt, tz));
    if (e <= s) continue; // past-midnight periods are not supported by the engine either
    start = Math.min(start, s);
    end = Math.max(end, e);
  }
  const closed = !Number.isFinite(start);
  if (closed) {
    start = ms(zonedToUtc(date, "17:00", tz));
    end = ms(zonedToUtc(date, "23:00", tz));
  }
  for (const b of extra) {
    start = Math.min(start, b.startMs);
    end = Math.max(end, b.endMs);
  }
  return { startMs: floorHour(start, tz), endMs: ceilHour(end, tz), closed };
}

export function xOf(t: number, range: Pick<TimelineRange, "startMs">, pxPerMin: number): number {
  return ((t - range.startMs) / MINUTE_MS) * pxPerMin;
}

export function timelineWidth(range: TimelineRange, pxPerMin: number): number {
  return xOf(range.endMs, range, pxPerMin);
}

/** Left + width in px, clamped to the range, never narrower than `minWidth`. */
export function blockBox(
  startMs: number,
  endMs: number,
  range: TimelineRange,
  pxPerMin: number,
  minWidth = 28,
): { left: number; width: number } {
  const s = Math.max(range.startMs, Math.min(startMs, range.endMs));
  const e = Math.max(s, Math.min(endMs, range.endMs));
  const left = xOf(s, range, pxPerMin);
  const width = Math.max(minWidth, xOf(e, range, pxPerMin) - left);
  return { left, width };
}

/** Every local hour inside the range, labelled "6 PM". */
export function hourTicks(range: TimelineRange, tz: string): { ms: number; label: string }[] {
  const out: { ms: number; label: string }[] = [];
  for (let t = ceilHour(range.startMs, tz); t <= range.endMs; t += HOUR) {
    out.push({ ms: t, label: formatTime(t, tz).replace(":00", "") });
  }
  return out;
}

export type TimelineBlockKind = "reservation" | "visit" | "hold";

export interface TimelineBlock {
  key: string;
  kind: TimelineBlockKind;
  /** The row this block is drawn on. */
  tableId: ID;
  startMs: number;
  endMs: number;
  /** Seated past the expected end: the over-turn tail runs to here (now). */
  overUntilMs: number | null;
  status: StatusKind;
  role: StatusRole;
  /** "6:30 Haddad · 4" */
  label: string;
  ariaLabel: string;
  reservationId: ID | null;
  visitId: ID | null;
  holdId: ID | null;
  /** A seated party on this row is expected to run into this reservation. */
  conflict: boolean;
}

/** Reservations (not yet seated), visits (seated / finished) and holds for one calendar date, in time order. */
export function buildTimelineBlocks(snap: StaffSnapshot, date: LocalDate, nowMs: number): TimelineBlock[] {
  const tz = snap.config.location.timeZone;
  const isToday = date === snap.today;
  const blocks: TimelineBlock[] = [];
  const activeTables = new Set(snap.config.tables.filter((t) => t.active).map((t) => t.id));

  for (const r of snap.reservations) {
    if (r.date !== date || r.locationId !== snap.config.location.id) continue;
    if (!["booked", "confirmed", "arrived"].includes(r.status)) continue;
    const g = guestById(snap, r.guestId);
    const name = surname(guestName(g));
    const late = isToday ? minutesLate(r, nowMs) : 0;
    const status: StatusKind = late >= snap.config.bookingRules.lateAlertMin ? "late" : (r.status as StatusKind);
    const startMs = ms(r.startsAt);
    const time = formatTime(startMs, tz).replace(/ [AP]M$/, "");
    for (const tableId of r.tableIds) {
      if (!activeTables.has(tableId)) continue;
      blocks.push({
        key: `res:${r.id}:${tableId}`,
        kind: "reservation",
        tableId,
        startMs,
        endMs: ms(r.endsAt),
        overUntilMs: null,
        status,
        role: STATUS_META[status].role,
        label: `${time} ${name} · ${r.partySize}`,
        ariaLabel:
          `${formatTime(startMs, tz)}, ${guestName(g)}, party of ${r.partySize}, ${tableLabel(snap, r.tableIds)}, ` +
          `${STATUS_META[status].label}${status === "late" ? ` ${late} minutes` : ""}`,
        reservationId: r.id,
        visitId: null,
        holdId: null,
        conflict: false,
      });
    }
  }

  for (const v of snap.visits) {
    if (v.locationId !== snap.config.location.id) continue;
    const seatedDate = localDateOf(v.seatedAt, tz);
    if (seatedDate !== date) continue;
    const g = guestById(snap, v.guestId);
    const full = g ? guestName(g) : v.name || "Walk-in";
    const startMs = ms(v.seatedAt);
    const expected = ms(v.expectedEndAt);
    const seated = v.status === "seated";
    const over = seated && isToday && nowMs > expected;
    const endMs = v.finishedAt ? ms(v.finishedAt) : expected;
    const status: StatusKind = seated ? (over ? "over_time" : "seated") : "finished";
    for (const tableId of v.tableIds) {
      if (!activeTables.has(tableId)) continue;
      blocks.push({
        key: `vis:${v.id}:${tableId}`,
        kind: "visit",
        tableId,
        startMs,
        endMs,
        overUntilMs: over ? nowMs : null,
        status,
        role: STATUS_META[status].role,
        label: `${formatTime(startMs, tz).replace(/ [AP]M$/, "")} ${surname(full)} · ${v.partySize}`,
        ariaLabel:
          `${formatTime(startMs, tz)}, ${full}, party of ${v.partySize}, ${tableLabel(snap, v.tableIds)}, ` +
          (seated
            ? over
              ? `over turn by ${spokenDuration((nowMs - expected) / MINUTE_MS)}`
              : `seated until ${formatTime(expected, tz)}`
            : "finished"),
        reservationId: v.reservationId,
        visitId: v.id,
        holdId: null,
        conflict: false,
      });
    }
  }

  for (const h of snap.holds) {
    if (h.locationId !== snap.config.location.id || h.releasedAt) continue;
    if (localDateOf(h.startsAt, tz) !== date || !activeTables.has(h.tableId)) continue;
    const startMs = ms(h.startsAt);
    blocks.push({
      key: `hold:${h.id}`,
      kind: "hold",
      tableId: h.tableId,
      startMs,
      endMs: ms(h.endsAt),
      overUntilMs: null,
      status: "held",
      role: STATUS_META.held.role,
      label: /^held\b/i.test(h.reason.trim()) ? h.reason.trim() : `Held · ${h.reason}`,
      ariaLabel: `Held from ${formatTime(startMs, tz)} to ${formatTime(h.endsAt, tz)}, ${h.reason}`,
      reservationId: null,
      visitId: null,
      holdId: h.id,
      conflict: false,
    });
  }

  // Conflicts: a seated party expected to run into the next reservation on the same row.
  for (const b of blocks) {
    if (b.kind !== "visit" || b.status === "finished") continue;
    const runsTo = Math.max(b.endMs, b.overUntilMs ?? 0);
    for (const n of blocks) {
      if (n.kind === "reservation" && n.tableId === b.tableId && n.startMs >= b.startMs && n.startMs < runsTo) {
        n.conflict = true;
      }
    }
  }

  return blocks.sort((a, b) => a.startMs - b.startMs || a.tableId.localeCompare(b.tableId) || a.key.localeCompare(b.key));
}

