/**
 * Rule-engine input. PURE types: no React, no Next, no I/O.
 * A StaffSnapshot plus `now` satisfies RuleInput (`{ ...snap, now: snap.clock.now }`).
 */
import type { Alert, AlertKind, EngineState, Guest, ISODateTime, LocationConfig } from "@/lib/domain/types";

export interface RuleInput extends EngineState {
  config: LocationConfig;
  /** Every alert of the location, any status (dedupe + reconcile). */
  alerts: Alert[];
  now: ISODateTime;
  /** Optional: lets titles name the guest ("Clark is 10 min late"). */
  guests?: Guest[];
}

/** The alert kinds this engine owns (it raises AND resolves them). */
export const ENGINE_ALERT_KINDS: readonly AlertKind[] = [
  "late_arrival",
  "no_show_prompt",
  "over_turn",
  "upcoming_conflict",
  "hold_released",
  "waitlist_no_response",
  "guest_waiting",
  "heads_up",
  "waitlist_fit",
];

export type Severity = Alert["severity"];
