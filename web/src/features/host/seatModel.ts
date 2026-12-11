/**
 * Seat mode: which entry of the suggestions a tapped table means, and what the
 * seat bar says about it. PURE.
 */
import type { ID, TableCandidate, TableLiveStatus } from "@/lib/domain/types";
import { compactDuration, formatCountdown } from "./format";

/**
 * - "seat": seat a reservation now (short tables allowed with "Seat anyway").
 * - "move-visit": move a seated party (short allowed with "Move anyway").
 * - "move-booking": re-assign a booking that is not seated yet (must fit its full turn).
 */
export type SeatIntent = "seat" | "move-visit" | "move-booking";

export type SeatTone = "ok" | "tight" | "blocked";

export interface SeatBarState {
  tone: SeatTone;
  /** "T3" / "T5 + T6"; null when nothing is picked. */
  targetLabel: string | null;
  tableIds: ID[];
  /** One honest line under the title. */
  reason: string;
  buttonLabel: string;
  allowShort: boolean;
  disabled: boolean;
}

/** Same set of ids, any order. */
export function sameTables(a: readonly ID[], b: readonly ID[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/**
 * Entries of `all` that include the tapped table: the table on its own first, then
 * predefined combinations in `all` order (best first). No free-form joining.
 */
export function candidatesForTable(all: readonly TableCandidate[], tableId: ID): TableCandidate[] {
  const single = all.filter((c) => c.tableIds.length === 1 && c.tableIds[0] === tableId);
  const combos = all.filter((c) => c.tableIds.length > 1 && c.tableIds.includes(tableId));
  return [...single, ...combos];
}

/** The entry for a pick (exact set) or null. */
export function findCandidate(all: readonly TableCandidate[], tableIds: readonly ID[]): TableCandidate | null {
  return all.find((c) => sameTables(c.tableIds, tableIds)) ?? null;
}

export interface TappedTable {
  id: ID;
  name: string;
  minSeats: number;
  maxSeats: number;
  status: TableLiveStatus;
  /** Who sits there (seated / over_time). */
  occupant?: string | null;
  minutesRemaining?: number | null;
  holdReason?: string | null;
  /** Formatted time of the next lock, e.g. "8:00 PM". */
  freeUntilLabel?: string | null;
}

export interface SeatBarInput {
  intent: SeatIntent;
  partySize: number;
  /** Full turn for this party (suggestions' durationMin). */
  durationMin: number;
  /** The picked entry from suggestions (`candidates` or `all`), if any. */
  candidate: TableCandidate | null;
  /** The table the host tapped when it matches no entry. */
  tapped?: TappedTable | null;
  /** Formats candidate.freeUntil ("8:00 PM"). */
  formatClock: (iso: string) => string;
  /** S5: when this party would finish if seated now ("7:45 PM"); seat / move-visit only. */
  finishLabel?: string | null;
}

/**
 * S5: the line under the seat-bar title in host words, not engine words.
 * "Their table · finish by 7:45 PM · next party 8:30 PM"
 * "Seats 4, 2 spare · finish by 7:45 PM · free after"
 */
export function hostReason(c: TableCandidate, finishLabel: string | null | undefined, formatClock: (iso: string) => string): string {
  const parts: string[] = [];
  if (c.assigned) parts.push("Their table");
  if (c.tableIds.length > 1) parts.push(`Joins ${c.label}`);
  const extra = c.reasons.find((r) => /^Seats \d+ \(\d+ spare\)$/.test(r));
  if (extra) parts.push(extra.replace(/ \((\d+) spare\)/, ", $1 spare"));
  else if (!c.assigned) parts.push("Right size");
  if (c.reasons.some((r) => r.startsWith("Large table"))) parts.push("big table, better kept for a big party");
  if (finishLabel) parts.push(`finish by ${finishLabel}`);
  const held = c.reasons.some((r) => r.endsWith("then held"));
  if (c.freeUntil) parts.push(held ? `held from ${formatClock(c.freeUntil)}` : `next party ${formatClock(c.freeUntil)}`);
  else parts.push("nothing after");
  if (c.reasons.includes("Not the preferred area")) parts.push("not their usual area");
  return parts.join(" · ");
}

function verb(intent: SeatIntent): { at: (label: string) => string; anyway: string } {
  if (intent === "seat") return { at: (l) => `Seat at ${l}`, anyway: "Seat anyway" };
  return { at: (l) => `Move to ${l}`, anyway: "Move anyway" };
}

export function seatBarState(input: SeatBarInput): SeatBarState {
  const { intent, partySize, durationMin, candidate, tapped, formatClock, finishLabel } = input;
  const v = verb(intent);

  if (candidate) {
    if (candidate.fitsFullTurn) {
      return {
        tone: "ok",
        targetLabel: candidate.label,
        tableIds: [...candidate.tableIds],
        reason: hostReason(candidate, intent === "move-booking" ? null : finishLabel, formatClock),
        buttonLabel: v.at(candidate.label),
        allowShort: false,
        disabled: false,
      };
    }
    const at = candidate.freeUntil ? formatClock(candidate.freeUntil) : "later";
    const have = candidate.minutesAvailable ?? 0;
    const tight = `Tight: ${candidate.label} is booked at ${at}. They'd have ${compactDuration(have)} of a ${compactDuration(durationMin)} turn.`;
    if (intent === "move-booking") {
      return {
        tone: "blocked",
        targetLabel: candidate.label,
        tableIds: [...candidate.tableIds],
        reason: `${tight} A booking can only move to a table that is free for its whole turn.`,
        buttonLabel: v.at(candidate.label),
        allowShort: false,
        disabled: true,
      };
    }
    return {
      tone: "tight",
      targetLabel: candidate.label,
      tableIds: [...candidate.tableIds],
      reason: tight,
      buttonLabel: v.anyway,
      allowShort: true,
      disabled: false,
    };
  }

  if (tapped) {
    // S4: a disabled button says why ("T2 is taken"), it never reads like a call to action.
    const blocked = (reason: string, label = `${tapped.name} is taken`): SeatBarState => ({
      tone: "blocked",
      targetLabel: tapped.name,
      tableIds: [tapped.id],
      reason,
      buttonLabel: label,
      allowShort: false,
      disabled: true,
    });
    if (tapped.status === "seated" || tapped.status === "over_time") {
      const left =
        tapped.minutesRemaining === null || tapped.minutesRemaining === undefined
          ? ""
          : `, ${formatCountdown(tapped.minutesRemaining)}`;
      return blocked(`${tapped.name} is seated (${tapped.occupant ?? "a party"}${left}).`);
    }
    if (tapped.status === "held") {
      return blocked(
        `${tapped.name} is held${tapped.holdReason ? ` (${tapped.holdReason})` : ""}. Release the hold first.`,
        `${tapped.name} is held`,
      );
    }
    if (tapped.status === "inactive") return blocked(`${tapped.name} is out of service.`, `${tapped.name} is closed`);
    if (tapped.maxSeats < partySize) {
      return blocked(
        `${tapped.name} seats ${tapped.maxSeats}. Party of ${partySize} needs a bigger table or a combination.`,
        `${tapped.name} is too small`,
      );
    }
    if (tapped.minSeats > partySize) {
      // Engine does not suggest it (too big), but a host may still choose it; the server checks it is free.
      return {
        tone: "tight",
        targetLabel: tapped.name,
        tableIds: [tapped.id],
        reason:
          `${tapped.name} is set for ${tapped.minSeats}–${tapped.maxSeats}. Seating ${partySize} here keeps it from a bigger party` +
          (tapped.freeUntilLabel ? `; it is needed at ${tapped.freeUntilLabel}.` : "."),
        buttonLabel: v.at(tapped.name),
        allowShort: false,
        disabled: false,
      };
    }
    return blocked(`${tapped.name} isn't free now${tapped.freeUntilLabel ? ` (next party ${tapped.freeUntilLabel})` : ""}.`);
  }

  return {
    tone: "blocked",
    targetLabel: null,
    tableIds: [],
    reason: `No table fits ${partySize} for the full turn. Tap a table to see how long it is free.`,
    buttonLabel: intent === "seat" ? "Seat" : "Move",
    allowShort: false,
    disabled: true,
  };
}
