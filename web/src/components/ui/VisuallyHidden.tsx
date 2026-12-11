import type { HTMLAttributes } from "react";
import { cn } from "@/lib/ui/cn";

/** Content for screen readers only. */
export function VisuallyHidden({
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("sr-only", className)} {...rest} />;
}
