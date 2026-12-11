import { cn } from "@/lib/ui/cn";
import { Icon } from "@/components/ui/Icon";

export interface MockRibbonProps {
  /** Default: "Demo - mock data - nothing is saved". */
  children?: React.ReactNode;
  className?: string;
}

/** Thin strip at the very top of every screen: this is a demo with mock data. */
export function MockRibbon({
  children = "Demo · mock data · nothing is saved",
  className,
}: MockRibbonProps) {
  return (
    <div
      role="note"
      aria-label="Demo notice"
      className={cn(
        "flex min-h-7 w-full items-center justify-center gap-1.5 bg-yellow-bg px-3 py-1",
        "text-center text-caption font-semibold text-yellow-text",
        className,
      )}
    >
      <Icon name="flask" size={14} />
      <span>{children}</span>
    </div>
  );
}
