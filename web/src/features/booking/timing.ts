import type { PublicReservation } from "@/lib/domain/types";

/**
 * Where a booked/confirmed reservation stands against the demo clock.
 * - "upcoming": not started yet (guest may change or cancel within the rules).
 * - "late": started, but the table is still held (until `holdUntil`, the start plus the
 *   location's no-show grace; older servers omit it, then until `endsAt`).
 * - "passed": past the hold. Only then does the page say the reservation has passed.
 */
export type GuestTiming = "upcoming" | "late" | "passed";

export function guestTiming(
  r: Pick<PublicReservation, "startsAt" | "endsAt" | "holdUntil">,
  nowMs: number,
): { timing: GuestTiming; holdUntil: string | null } {
  const holdUntil = r.holdUntil ?? null;
  if (nowMs < Date.parse(r.startsAt)) return { timing: "upcoming", holdUntil };
  const until = Date.parse(holdUntil ?? r.endsAt);
  return { timing: nowMs < until ? "late" : "passed", holdUntil };
}
