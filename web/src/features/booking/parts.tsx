"use client";

/**
 * Small building blocks of the guest flow the design system left to feat-guest:
 * step header, sticky action bar, polite live region.
 */
import { forwardRef, type ReactNode } from "react";
import { Button, Icon } from "@/components/ui";
import { cn } from "@/lib/ui";

export interface StepHeaderProps {
  stepLabel?: string | null;
  title: ReactNode;
  intro?: ReactNode;
  back?: { label: string; onClick: () => void } | null;
  /** Extra line under the intro (e.g. location name + Change). */
  aside?: ReactNode;
}

/** Back button, "Step 2 of 4", the guest display <h1 tabIndex=-1>, the brand hairline and an intro line. */
export const StepHeader = forwardRef<HTMLHeadingElement, StepHeaderProps>(function StepHeader(
  { stepLabel, title, intro, back, aside },
  ref,
) {
  return (
    <div className="flex flex-col">
      {back ? (
        <div className="-ml-3 mb-2">
          <Button
            variant="plain"
            onClick={back.onClick}
            aria-label={back.label}
            leading={<Icon name="chevron-left" size={20} strokeWidth={2.4} />}
          >
            Back
          </Button>
        </div>
      ) : null}
      {stepLabel ? <p className="mb-1.5 text-footnote text-text-secondary">{stepLabel}</p> : null}
      <h1 ref={ref} tabIndex={-1} className="text-guest-display font-brand text-text-primary outline-none">
        {title}
      </h1>
      <div aria-hidden="true" className="mb-3 mt-4 h-px w-8 bg-brand-accent opacity-60" />
      {intro ? <p className="max-w-[44ch] text-callout text-text-secondary">{intro}</p> : null}
      {aside}
    </div>
  );
});

/**
 * Primary action area. Phone (< 768px): sticky translucent bar at the bottom of
 * the column with safe-area padding. >= 768px: inline at the end of the content.
 */
export function ActionBar({ summary, children }: { summary?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cn(
        "z-20 mt-10",
        "max-md:sticky max-md:bottom-0 max-md:-mx-5 max-md:mt-8 max-md:px-5 max-md:pt-3",
        "max-md:pb-[max(16px,env(safe-area-inset-bottom))] max-md:material-bar max-md:hairline-t",
      )}
    >
      {summary ? (
        <p className="tabular mb-2 text-center text-subhead text-text-secondary md:mb-3 md:text-left">{summary}</p>
      ) : null}
      {children}
    </div>
  );
}

/** Visually hidden polite announcer. Change `message` to announce. */
export function LiveRegion({ message, assertive = false }: { message: string; assertive?: boolean }) {
  return (
    <div className="sr-only" role={assertive ? "alert" : "status"} aria-live={assertive ? "assertive" : "polite"} aria-atomic="true">
      {message}
    </div>
  );
}

/** Section label above a control group (footnote, semibold, secondary). */
export function SectionLabel({ id, children, trailing }: { id?: string; children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-footnote font-semibold text-text-secondary">
        {children}
      </h2>
      {trailing ? <span className="text-footnote text-text-secondary">{trailing}</span> : null}
    </div>
  );
}

/** tel: href for a display phone number ("(212) 555-0100" -> "tel:2125550100"). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/**
 * Inline phone link with a 44px tall hit target (usability-06). Sits in running
 * text: min-h-11 gives the 44px box, and the matching negative vertical margin
 * keeps the line height unchanged (the target overlaps the text above and below).
 */
export function TelLink({ phone, className }: { phone: string; className?: string }) {
  return (
    <a
      href={telHref(phone)}
      className={cn(
        "tabular -my-3.5 inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-2",
        className,
      )}
    >
      {phone}
    </a>
  );
}

/**
 * Section heading above a GroupedList, rendered as a real <h2> so the guest pages
 * keep a sequential outline (h1 -> h2). Matches GroupedList's own caption styling.
 * Pass the same text as the list's aria-label.
 */
export function GroupHeading({ id, children, action }: { id?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-8 items-end justify-between gap-3 px-4 pb-1.5">
      <h2 id={id} className="text-footnote font-semibold text-text-secondary">
        {children}
      </h2>
      {action}
    </div>
  );
}
