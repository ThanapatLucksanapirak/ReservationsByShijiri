// feat-ops: time-rule engine UI, alerts, demo clock, mock outbox, demo tools.
// Barrel kept stable for StaffShell (DemoClockChip, OpsTicker) and feat-host (AlertsCenter, NeedsYouStack).

/** Bell + sheet of active alerts. Count = active warning / critical only. */
export { AlertsCenter } from "./AlertsCenter";
/** "Needs you" cards (max 3 by default) with their actions; renders nothing when calm. */
export { NeedsYouStack } from "./NeedsYouStack";
/** Demo clock chip for the staff top bar; links to /ops. */
export { DemoClockChip } from "./DemoClockChip";
/** Invisible: runs the time-rule engine every ~5 s and after clock changes. */
export { OpsTicker } from "./OpsTicker";
/** The /ops page body. */
export { OpsPage } from "./OpsPage";
export { runTick } from "./tick";
