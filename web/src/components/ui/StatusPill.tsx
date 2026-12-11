import { cn } from "@/lib/ui/cn";
import { toneClasses, type Tone } from "./Badge";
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

export interface StatusMeta {
  label: string;
  tone: Tone;
  icon: IconName;
}

/** Single source of truth for how a status looks. Never colour alone. */
export const STATUS_META: Record<StatusKind, StatusMeta> = {
  booked: { label: "Booked", tone: "neutral", icon: "calendar" },
  confirmed: { label: "Confirmed", tone: "green", icon: "check-circle" },
  arrived: { label: "Arrived", tone: "purple", icon: "map-pin" },
  seated: { label: "Seated", tone: "blue", icon: "users" },
  finished: { label: "Finished", tone: "neutral", icon: "check" },
  cancelled: { label: "Cancelled", tone: "neutral", icon: "x-circle" },
  no_show: { label: "No-show", tone: "red", icon: "alert" },
  late: { label: "Late", tone: "orange", icon: "clock" },
  waiting: { label: "Waiting", tone: "yellow", icon: "clock" },
  notified: { label: "Notified", tone: "purple", icon: "bell" },
  left: { label: "Left", tone: "neutral", icon: "x-circle" },
  open: { label: "Open", tone: "green", icon: "check" },
  reserved_soon: { label: "Reserved soon", tone: "orange", icon: "calendar" },
  over_time: { label: "Over time", tone: "red", icon: "clock" },
  held: { label: "Held", tone: "purple", icon: "lock" },
  inactive: { label: "Inactive", tone: "neutral", icon: "minus" },
};

export function statusMeta(kind: StatusKind): StatusMeta {
  return STATUS_META[kind] ?? { label: String(kind), tone: "neutral", icon: "info" };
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
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold",
        size === "sm" ? "px-2 py-0.5 text-caption" : "px-2.5 py-[3px] text-footnote",
        toneClasses[meta.tone],
        className,
      )}
    >
      <Icon name={meta.icon} size={size === "sm" ? 12 : 14} strokeWidth={2.25} />
      {label ?? meta.label}
    </span>
  );
}
