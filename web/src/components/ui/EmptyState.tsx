import type { ReactNode } from "react";
import { cn } from "@/lib/ui/cn";
import { Icon, type IconName } from "./Icon";

export interface EmptyStateProps {
  icon?: IconName;
  title: ReactNode;
  /** One or two calm sentences: what this is and what to do next. */
  body?: ReactNode;
  /** Usually one <Button>. */
  action?: ReactNode;
  /** Compact = less padding, for panels and list sections. */
  compact?: boolean;
  /** Heading level for the title. Default h2. */
  titleAs?: "h1" | "h2" | "h3" | "p";
  className?: string;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  compact = false,
  titleAs: Title = "h2",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        compact ? "gap-2 px-4 py-6" : "gap-3 px-6 py-12",
        className,
      )}
    >
      {icon && (
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-fill text-label-2",
            compact ? "size-11" : "size-16",
          )}
        >
          <Icon name={icon} size={compact ? 22 : 30} />
        </span>
      )}
      <Title className={cn("text-label", compact ? "text-headline" : "text-title-3")}>{title}</Title>
      {body && (
        <p className={cn("max-w-[42ch] text-label-2", compact ? "text-subhead" : "text-callout")}>
          {body}
        </p>
      )}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
