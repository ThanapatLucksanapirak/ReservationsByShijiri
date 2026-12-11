/**
 * What a floor tile says (status word, lines, flags, aria sentence). PURE.
 * The live status comes from snapshot.tableStates (never recomputed here).
 */
import { MINUTE_MS, formatTime, localDateOf, ms } from "@/lib/domain/time";
import { minutesLate } from "@/lib/domain/status";
import type { Guest, ID, LocalDate, Reservation, StaffSnapshot, Table, TableState, Visit } from "@/lib/domain/types";
import { guestById, tableLabel, visitName } from "@/lib/client/selectors";
import { guestName } from "@/lib/client/format";
import type { IconName, StatusKind, StatusRole } from "@/components/ui";
import { STATUS_META } from "@/components/ui/StatusPill";
import { compactDuration, formatCountdown, spokenCountdown, spokenDuration, surname } from "./format";

export type TileFlag = "late" | "allergy" | "vip";

export interface TileModel {
  tableId: ID;
  /** Drives border / fill / glyph. "booked" + "free" are used when viewing another date. */
  look: StatusKind | "free";
  role: StatusRole;
  icon: IconName;
  statusText: string;
  sub: string;
  /** Sub line uses the late colour. */
  subLate: boolean;
  flags: TileFlag[];
  /** 0..1 elapsed share of the turn (seated / over only). */
  progress: number | null;
  /** The other table(s) of a combination when this is not the first one ("with T5"). */
  withLabel: string | null;
  visitId: ID | null;
  reservationId: ID | null;
  ariaLabel: string;
}

export function guestFlags(guest: Guest | null, r: Reservation | null): TileFlag[] {
  const flags: TileFlag[] = [];
  const allergy = (r?.dietary ?? "").trim() !== "" || !!guest?.tags.some((t) => /^allergy/i.test(t));
  if (allergy) flags.push("allergy");
  if (guest?.tags.some((t) => t.toUpperCase() === "VIP")) flags.push("vip");
  return flags;
}

/** "Shellfish allergy" from reservation dietary, else the guest's "Allergy: shellfish" tag. */
export function allergyText(guest: Guest | null, r: Reservation | null): string | null {
  const d = (r?.dietary ?? "").trim();
  if (d) return d;
  const tag = guest?.tags.find((t) => /^allergy/i.test(t));
  if (!tag) return null;
  const what = tag.replace(/^allergy\s*:?\s*/i, "").trim();
  return what ? `${what.charAt(0).toUpperCase()}${what.slice(1)} allergy` : "Allergy";
}

const seatsText = (t: Table) => (t.minSeats === t.maxSeats || t.minSeats <= 1 ? `${t.maxSeats}` : `${t.minSeats}–${t.maxSeats}`);

function seatsSpoken(t: Table): string {
  return t.minSeats > 1 && t.minSeats !== t.maxSeats ? `${t.minSeats} to ${t.maxSeats} seats` : `${t.maxSeats} seats`;
}

export function tileModel(
  snap: StaffSnapshot,
  table: Table,
  state: TableState | null,
  ctx: { date: LocalDate; isToday: boolean; nowMs: number },
): TileModel {
  const tz = snap.config.location.timeZone;
  const prefix = `Table ${table.name}, ${seatsSpoken(table)}`;

  if (!ctx.isToday) {
    const res = snap.reservations
      .filter((r) => r.date === ctx.date && r.tableIds.includes(table.id) && ["booked", "confirmed", "arrived"].includes(r.status))
      .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
    const first = res[0];
    if (!first) {
      return base(table, "free", "neutral", "circle", "Free", "No bookings", `${prefix}, no bookings on this day`);
    }
    const g = guestById(snap, first.guestId);
    const more = res.length > 1 ? ` · +${res.length - 1} more` : "";
    return {
      ...base(
        table,
        "booked",
        STATUS_META.reserved_soon.role,
        "calendar",
        `${formatTime(first.startsAt, tz).replace(/ [AP]M$/, "")} · ${first.partySize}`,
        `${surname(guestName(g))}${more}`,
        `${prefix}, first booking ${formatTime(first.startsAt, tz)}, ${guestName(g)} party of ${first.partySize}` +
          (res.length > 1 ? `, ${res.length} bookings on this day` : ""),
      ),
      flags: guestFlags(g, first),
      reservationId: first.id,
    };
  }

  const status = state?.status ?? "open";
  const meta = STATUS_META[status];
  const visit: Visit | null = state?.visitId ? (snap.visits.find((v) => v.id === state.visitId) ?? null) : null;
  const next = state?.nextReservationId ? (snap.reservations.find((r) => r.id === state.nextReservationId) ?? null) : null;
  const nextGuest = next ? guestById(snap, next.guestId) : null;
  // Locks on a later day are not "next" for tonight's floor.
  const sameDay = (t: string | null | undefined) => !!t && localDateOf(t, tz) === ctx.date;
  const nextAt = sameDay(state?.nextReservationAt) ? formatTime(state!.nextReservationAt!, tz) : null;

  if ((status === "seated" || status === "over_time") && visit) {
    const name = visitName(snap, visit);
    const vRes = visit.reservationId ? (snap.reservations.find((r) => r.id === visit.reservationId) ?? null) : null;
    const vGuest = guestById(snap, visit.guestId);
    const remaining = state?.minutesRemaining ?? Math.round((ms(visit.expectedEndAt) - ctx.nowMs) / MINUTE_MS);
    const total = Math.max(1, (ms(visit.expectedEndAt) - ms(visit.seatedAt)) / MINUTE_MS);
    const elapsed = (ctx.nowMs - ms(visit.seatedAt)) / MINUTE_MS;
    const isFirst = visit.tableIds[0] === table.id;
    const others = visit.tableIds.filter((id) => id !== table.id);
    const withLabel = !isFirst && others.length ? `with ${tableLabel(snap, [visit.tableIds[0]])}` : null;
    const over = status === "over_time";
    return {
      tableId: table.id,
      look: status,
      role: meta.role,
      icon: meta.icon,
      statusText: over ? formatCountdown(remaining) : `${visit.partySize} · ${formatCountdown(remaining)}`,
      sub: withLabel ?? (over ? `over · ${surname(name)}` : `${surname(name)}${nextAt ? ` · next ${nextAt.replace(/ [AP]M$/, "")}` : ""}`),
      subLate: false,
      flags: guestFlags(vGuest, vRes),
      progress: Math.max(0, Math.min(1, elapsed / total)),
      withLabel,
      visitId: visit.id,
      reservationId: visit.reservationId,
      ariaLabel:
        `${prefix}, ${over ? "over turn" : "seated"}, ${name} party of ${visit.partySize}, ${spokenCountdown(remaining)}` +
        (others.length ? `, joined with ${tableLabel(snap, others)}` : "") +
        (nextAt ? `, next reservation ${nextAt}` : ""),
    };
  }

  if (status === "held") {
    const hold = state?.holdId ? snap.holds.find((h) => h.id === state.holdId) : null;
    const from = hold ? formatTime(hold.startsAt, tz) : null;
    return {
      ...base(
        table,
        "held",
        meta.role,
        meta.icon,
        "Held",
        hold ? `${from ? `from ${from.replace(/ [AP]M$/, "")} · ` : ""}${hold.reason}` : "Held",
        `${prefix}, held${hold ? `, ${hold.reason}, from ${from}` : ""}`,
      ),
    };
  }

  if (status === "reserved_soon" && next) {
    const late = minutesLate(next, ctx.nowMs);
    const isLate = late >= snap.config.bookingRules.lateAlertMin;
    const who = surname(guestName(nextGuest));
    // Not due yet: say how long the table is free (too short for a turn, so not "Open").
    const freeMin = Math.round((ms(next.startsAt) - ctx.nowMs) / MINUTE_MS);
    const sub =
      next.status === "arrived"
        ? `${who} · here`
        : isLate
          ? `${who} · ${late} min late`
          : freeMin > 0
            ? `${who} · free ${compactDuration(freeMin)}`
            : who;
    const flags = guestFlags(nextGuest, next);
    if (isLate) flags.unshift("late");
    return {
      ...base(
        table,
        "reserved_soon",
        meta.role,
        meta.icon,
        `${nextAt?.replace(/ [AP]M$/, "") ?? ""} · ${next.partySize}`,
        sub,
        `${prefix}, reserved soon, ${guestName(nextGuest)} party of ${next.partySize} at ${nextAt}` +
          (next.status === "arrived" ? ", arrived and waiting" : isLate ? `, ${late} minutes late` : ""),
      ),
      subLate: isLate,
      flags,
      reservationId: next.id,
    };
  }

  if (status === "inactive") {
    return base(table, "inactive", meta.role, meta.icon, "Off", "Out of service", `${prefix}, out of service`);
  }

  // open (or reserved_soon without a loaded reservation)
  const freeUntil = sameDay(state?.freeUntil) ? ms(state!.freeUntil!) : null;
  const minutesFree = freeUntil === null ? null : Math.max(0, Math.round((freeUntil - ctx.nowMs) / MINUTE_MS));
  const heldAfter = state?.freeUntilKind === "hold";
  const sub =
    freeUntil === null
      ? "all night"
      : heldAfter
        ? `until ${formatTime(freeUntil, tz).replace(/ [AP]M$/, "")} · held after`
        : `until ${formatTime(freeUntil, tz).replace(/ [AP]M$/, "")} · ${compactDuration(minutesFree ?? 0)}`;
  return {
    ...base(
      table,
      status === "reserved_soon" ? "reserved_soon" : "open",
      STATUS_META[status === "reserved_soon" ? "reserved_soon" : "open"].role,
      STATUS_META[status === "reserved_soon" ? "reserved_soon" : "open"].icon,
      status === "reserved_soon" ? "Reserved soon" : "Open",
      sub,
      `${prefix}, ${status === "reserved_soon" ? "reserved soon" : "open"}, ` +
        (freeUntil === null
          ? "free all night"
          : `free until ${formatTime(freeUntil, tz)}, ${spokenDuration(minutesFree ?? 0)}${heldAfter ? ", held after that" : ""}`),
    ),
    flags: next ? guestFlags(nextGuest, next) : [],
  };
}

function base(
  table: Table,
  look: TileModel["look"],
  role: StatusRole,
  icon: IconName,
  statusText: string,
  sub: string,
  ariaLabel: string,
): TileModel {
  return {
    tableId: table.id,
    look,
    role,
    icon,
    statusText,
    sub,
    subLate: false,
    flags: [],
    progress: null,
    withLabel: null,
    visitId: null,
    reservationId: null,
    ariaLabel,
  };
}

export { seatsText };
