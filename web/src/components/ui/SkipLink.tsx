import { cn } from "@/lib/ui/cn";

export interface SkipLinkProps {
  /** Target element id. Default "main". */
  targetId?: string;
  children?: React.ReactNode;
  className?: string;
}

/** First focusable element on the page: jumps past navigation. */
export function SkipLink({
  targetId = "main",
  children = "Skip to main content",
  className,
}: SkipLinkProps) {
  return (
    <a
      href={`#${targetId}`}
      className={cn(
        "sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100]",
        "focus:rounded-sm focus:bg-surface focus:px-4 focus:py-3 focus:text-callout",
        "focus:font-semibold focus:text-accent-text focus:shadow-2",
        className,
      )}
    >
      {children}
    </a>
  );
}
