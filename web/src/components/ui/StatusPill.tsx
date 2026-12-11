import { cn } from "@/lib/ui/cn";
import type { Tone } from "./Badge";
import { Icon, type IconName } from "./Icon";

/** Reservation, waitlist and live-table statuses (plus the derived "late"). */
export type StatusKind =
  // reservation
  | "booked"
  | "confirmed"
  | "arrived"
  | "seated"
  | "finished"
  | "cancelled"
  | "no_show"
  | "late"
  // waitlist
  | "waiting"
  | "notified"
  | "left"
  // table
  | "open"
  | "reserved_soon"
  | "over_time"
  | "held"
  | "inactive";

/** DESIGN.md status roles. Each maps to `--<role>`, `--<role>-bg`, `--<role>-text`. */
export type StatusRole =
  | "status-available"
  | "status-reserved-soon"
  | "status-seated"
  | "status-over-turn"
  | "status-check-dropped"
  | "status-blocked"
  | "waitlist-waiting"
  | "waitlist-notified"
  | "alert-late"
  | "alert-vip"
  | "alert-allergy"
  | "neutral";

/** Pill classes per role: tint background + AA text colour (never colour alone: pills always add a glyph + word). */
export const roleClasses: Record<StatusRole, string> = {
  "status-available": "bg-status-available-bg text-status-available-text",
  "status-reserved-soon": "bg-status-reserved-soon-bg text-status-reserved-soon-text",
  "status-seated": "bg-status-seated-bg text-status-seated-text",
  "status-over-turn": "bg-status-over-turn-bg text-status-over-turn-text",
  "status-check-dropped": "bg-status-check-dropped-bg text-status-check-dropped-text",
  "status-blocked": "bg-status-blocked-bg text-status-blocked-text",
  "waitlist-waiting": "bg-waitlist-waiting-bg text-waitlist-waiting-text",
  "waitlist-notified": "bg-waitlist-notified-bg text-waitlist-notified-text",
  "alert-late": "bg-alert-late-bg text-alert-late-text",
  "alert-vip": "bg-alert-vip-bg text-alert-vip-text",
  "alert-allergy": "bg-alert-allergy-bg text-alert-allergy-text",
  neutral: "bg-fill text-text-secondary",
};

/** Base (graphic) colour per role as a CSS value, for floor shapes / service-line bars. */
export function roleColor(role: StatusRole): string {
  return role === "neutral" ? "var(--text-tertiary)" : `var(--${role})`;
}

export interface StatusMeta {
  label: string;
  /** Legacy colour family (Badge tones). Prefer `role`. */
  tone: Tone;
  /** DESIGN.md status role (source of the pill / floor colours). */
  role: StatusRole;
  icon: IconName;
}

/** Single source of truth for how a status looks. Never colour alone. */
export const STATUS_META: Record<StatusKind, StatusMeta> = {
  booked: { label: "Booked", tone: "neutral", role: "neutral", icon: "calendar" },
  confirmed: { label: "Confirmed", tone: "green", role: "status-available", icon: "check-circle" },
  arrived: { label: "Arrived", tone: "orange", role: "status-reserved-soon", icon: "map-pin" },
  seated: { label: "Seated", tone: "blue", role: "status-seated", icon: "user" },
  finished: { label: "Finished", tone: "neutral", role: "neutral", icon: "check" },
  cancelled: { label: "Cancelled", tone: "neutral", role: "neutral", icon: "x-circle" },
  no_show: { label: "No-show", tone: "red", role: "status-over-turn", icon: "alert" },
  late: { label: "Late", tone: "orange", role: "alert-late", icon: "clock" },
  waiting: { label: "Waiting", tone: "neutral", role: "waitlist-waiting", icon: "hourglass" },
  notified: { label: "Notified", tone: "neutral", role: "waitlist-notified", icon: "bell" },
  left: { label: "Left", tone: "neutral", role: "neutral", icon: "x-circle" },
  open: { label: "Open", tone: "green", role: "status-available", icon: "circle" },
  reserved_soon: { label: "Reserved soon", tone: "yellow", role: "status-reserved-soon", icon: "clock" },
  over_time: { label: "Over turn", tone: "red", role: "status-over-turn", icon: "alert" },
  held: { label: "Held", tone: "neutral", role: "status-blocked", icon: "lock" },
  inactive: { label: "Off", tone: "neutral", role: "status-blocked", icon: "lock" },
};

export function statusMeta(kind: StatusKind): StatusMeta {
  return STATUS_META[kind] ?? { label: String(kind), tone: "neutral", role: "neutral", icon: "info" };
}

export interface StatusPillProps {
  kind: StatusKind;
  /** Override the default text label (colour + icon stay). */
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

export function StatusPill({ kind, label, size = "md", className }: StatusPillProps) {
  const meta = statusMeta(kind);
  return (
    <span
      data-status={kind}
      className={cn(
        "tabular inline-flex items-center gap-1 whitespace-nowrap rounded-full text-caption font-semibold",
        size === "sm" ? "h-5 pl-1.5 pr-2" : "h-6 pl-1.5 pr-2",
        roleClasses[meta.role],
        className,
      )}
    >
      <Icon name={meta.icon} size={size === "sm" ? 12 : 14} strokeWidth={2} />
      {label ?? meta.label}
    </span>
  );
}
