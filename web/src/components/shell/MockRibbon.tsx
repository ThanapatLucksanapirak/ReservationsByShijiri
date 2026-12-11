import { cn } from "@/lib/ui/cn";
import { Icon } from "@/components/ui/Icon";

export interface MockRibbonProps {
  /** Default: "Demo - mock data - nothing is saved". */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Thin strip at the very top of every screen: this is a demo with mock data.
 * A named region landmark so all page content sits inside a landmark (axe "region").
 * Height is --ribbon-h (28px) on one line; it never shrinks inside a flex column.
 */
export function MockRibbon({
  children = "Demo · mock data · nothing is saved",
  className,
}: MockRibbonProps) {
  return (
    <div
      role="region"
      aria-label="Demo notice"
      className={cn(
        "flex min-h-[var(--ribbon-h)] w-full shrink-0 items-center justify-center gap-1.5 bg-fill px-3 py-1",
        "text-center text-footnote text-text-secondary",
        className,
      )}
    >
      <Icon name="flask" size={14} />
      <span>{children}</span>
    </div>
  );
}
