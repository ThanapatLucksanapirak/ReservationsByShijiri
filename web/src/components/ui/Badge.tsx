import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/ui/cn";

export type Tone =
  | "neutral"
  | "blue"
  | "green"
  | "orange"
  | "red"
  | "yellow"
  | "purple";

export const toneClasses: Record<Tone, string> = {
  neutral: "bg-fill text-text-secondary",
  blue: "bg-accent-tint text-accent",
  green: "bg-green-bg text-green-text",
  orange: "bg-orange-bg text-orange-text",
  red: "bg-red-bg text-red-text",
  yellow: "bg-yellow-bg text-yellow-text",
  purple: "bg-purple-bg text-purple-text",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  size?: "sm" | "md";
  leading?: ReactNode;
}

/** Small non-interactive label (tags like VIP, Allergy, counts). */
export function Badge({
  tone = "neutral",
  size = "md",
  leading,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full font-semibold",
        size === "sm" ? "h-5 px-2 text-caption" : "h-6 px-2 text-caption",
        toneClasses[tone],
        className,
      )}
      {...rest}
    >
      {leading}
      <span className="truncate">{children}</span>
    </span>
  );
}
