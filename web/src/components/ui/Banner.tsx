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
  info: { box: "bg-accent-bg", icon: "info", text: "text-accent-text" },
  success: { box: "bg-green-bg", icon: "check-circle", text: "text-green-text" },
  warning: { box: "bg-orange-bg", icon: "alert", text: "text-orange-text" },
  error: { box: "bg-red-bg", icon: "x-circle", text: "text-red-text" },
  mock: { box: "bg-yellow-bg border border-dashed border-yellow-text/50", icon: "flask", text: "text-yellow-text" },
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
        {children && <div className="text-subhead text-label">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className={cn(
            "-my-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10",
            t.text,
          )}
        >
          <Icon name="x" size={16} strokeWidth={2.25} />
        </button>
      )}
    </div>
  );
}
