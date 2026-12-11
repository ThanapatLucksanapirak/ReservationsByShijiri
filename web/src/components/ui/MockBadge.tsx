import { cn } from "@/lib/ui/cn";

export interface MockBadgeProps {
  /** Text shown. Default "Mock". */
  children?: React.ReactNode;
  className?: string;
}

/** Marks anything that is demo / mock data. */
export function MockBadge({ children = "Mock", className }: MockBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-[6px] border border-dashed border-yellow-text/60",
        "bg-yellow-bg px-1.5 py-px text-caption font-semibold uppercase tracking-wide text-yellow-text",
        className,
      )}
    >
      {children}
    </span>
  );
}
