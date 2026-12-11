import type { CSSProperties } from "react";
import { cn } from "@/lib/ui/cn";

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  /** "text" = one line, "block" = rounded rectangle, "circle". */
  shape?: "text" | "block" | "circle";
  className?: string;
  style?: CSSProperties;
}

/** Decorative loading placeholder. Pair with an sr-only "Loading" status. */
export function Skeleton({
  width,
  height,
  shape = "text",
  className,
  style,
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block animate-shimmer bg-fill",
        shape === "text" && "h-4 rounded-[6px]",
        shape === "block" && "rounded-md",
        shape === "circle" && "rounded-full",
        className,
      )}
      style={{ width, height, ...style }}
    />
  );
}
