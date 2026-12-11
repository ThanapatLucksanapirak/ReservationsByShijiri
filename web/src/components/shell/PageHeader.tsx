import type { ReactNode } from "react";
import { cn } from "@/lib/ui/cn";

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Small line above the title (e.g. the location name). */
  eyebrow?: ReactNode;
  /** Buttons at the end (wrap under the title on narrow screens). */
  actions?: ReactNode;
  /** Content under the title row (segmented control, filters). */
  children?: ReactNode;
  className?: string;
}

/** Large-title header for a staff page. Renders the page <h1>. */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  children,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-3 px-4 pb-3 pt-5 md:px-6 md:pt-7", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-0.5 text-footnote font-semibold uppercase tracking-wide text-label-2">
              {eyebrow}
            </p>
          )}
          <h1 className="text-large-title text-label [overflow-wrap:anywhere]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-callout text-label-2">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export interface PageBodyProps {
  children: ReactNode;
  /** Max content width: narrow 720, wide 1120, full = none. Default full. */
  width?: "narrow" | "wide" | "full";
  className?: string;
}

/** Standard page padding (16px phone, 24px tablet+) and vertical rhythm. */
export function PageBody({ children, width = "full", className }: PageBodyProps) {
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-6 px-4 pb-6 md:px-6",
        width === "narrow" && "max-w-[720px]",
        width === "wide" && "max-w-[1120px]",
        className,
      )}
    >
      {children}
    </div>
  );
}
