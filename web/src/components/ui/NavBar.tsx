import type { ReactNode } from "react";
import { cn } from "@/lib/ui/cn";

export interface NavBarProps {
  title: ReactNode;
  /** Small text under the large title. */
  subtitle?: ReactNode;
  /** Start slot (back button, location switcher). */
  leading?: ReactNode;
  /** End slot (actions). */
  trailing?: ReactNode;
  /** Large title under the bar (default) or a compact centred title. */
  large?: boolean;
  /** Stick to the top of the scroll container. Default true. */
  sticky?: boolean;
  /** Heading level for the title. Default h1. */
  titleAs?: "h1" | "h2";
  /** Extra content under the title (segmented control, search). */
  children?: ReactNode;
  className?: string;
}

/** Translucent blurred navigation bar with an optional large title. */
export function NavBar({
  title,
  subtitle,
  leading,
  trailing,
  large = true,
  sticky = true,
  titleAs: Title = "h1",
  children,
  className,
}: NavBarProps) {
  return (
    <header
      className={cn(
        "material-bar hairline-b z-30 w-full",
        sticky && "sticky top-0",
        className,
      )}
    >
      {large ? (
        <div className="flex min-h-[52px] w-full items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 flex-1 items-center justify-start gap-1">{leading}</div>
          <div className="flex shrink-0 items-center justify-end gap-1">{trailing}</div>
        </div>
      ) : (
        <div className="grid min-h-[52px] w-full grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
          <div className="flex min-w-0 items-center justify-start gap-1">{leading}</div>
          <Title className="min-w-0 truncate text-center text-headline text-label">{title}</Title>
          <div className="flex min-w-0 items-center justify-end gap-1">{trailing}</div>
        </div>
      )}
      {large && (
        <div className="px-4 pb-3">
          <Title className="text-large-title text-label [overflow-wrap:anywhere]">{title}</Title>
          {subtitle && <p className="mt-0.5 text-subhead text-label-2">{subtitle}</p>}
        </div>
      )}
      {children && <div className="px-4 pb-3">{children}</div>}
    </header>
  );
}
