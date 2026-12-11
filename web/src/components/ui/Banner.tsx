import type { ReactNode } from "react";
import { cn } from "@/lib/ui/cn";
import { Icon, type IconName } from "./Icon";

export type BannerTone = "info" | "success" | "warning" | "error" | "mock";

export interface BannerProps {
  tone?: BannerTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Button(s) at the end. */
  action?: ReactNode;
  onDismiss?: () => void;
  /** Override the default icon. */
  icon?: IconName;
  className?: string;
}

const tones: Record<BannerTone, { box: string; icon: IconName; text: string }> = {
  info: { box: "bg-accent-tint", icon: "info", text: "text-accent" },
  success: { box: "bg-success-bg", icon: "check-circle", text: "text-success-text" },
  warning: { box: "bg-warning-bg", icon: "alert", text: "text-warning-text" },
  error: { box: "bg-danger-bg", icon: "x-circle", text: "text-danger-text" },
  mock: { box: "bg-fill", icon: "flask", text: "text-text-secondary" },
};

/** Inline message. "error" uses role="alert"; the rest are role="status". */
export function Banner({
  tone = "info",
  title,
  children,
  action,
  onDismiss,
  icon,
  className,
}: BannerProps) {
  const t = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      data-tone={tone}
      className={cn("flex items-start gap-3 rounded-md px-4 py-3", t.box, className)}
    >
      <Icon name={icon ?? t.icon} size={20} className={cn("mt-px", t.text)} />
      <div className="min-w-0 flex-1">
        {title && <p className={cn("text-subhead font-semibold", t.text)}>{title}</p>}
        {children && <div className="text-subhead text-text-primary">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className={cn(
            "-my-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-[color-mix(in_srgb,currentColor_10%,transparent)]",
            t.text,
          )}
        >
          <Icon name="x" size={16} strokeWidth={2.25} />
        </button>
      )}
    </div>
  );
}
