import type { AlertKind, ID } from "@/lib/domain/types";

/** Response of POST /api/ops/tick. */
export interface TickRaised {
  locationId: ID;
  id: ID;
  key: string;
  kind: AlertKind;
  severity: "info" | "warning" | "critical";
  title: string;
}

export interface TickResult {
  now: string;
  applied: number;
  skipped: number;
  version: number;
  /** Alerts this tick created (all locations). */
  raised: TickRaised[];
  /** Holds this tick released: "P2". */
  releasedHolds: { locationId: ID; holdId: ID; table: string }[];
  /** Rows closed by the end-of-day rollover this tick (no-shows, finished visits, expired waitlist). Optional. */
  closedOut?: number;
}
