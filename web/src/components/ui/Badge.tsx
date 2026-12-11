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
  neutral: "bg-gray-bg text-gray-text",
  blue: "bg-accent-bg text-accent-text",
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
        size === "sm" ? "px-2 py-0.5 text-caption" : "px-2.5 py-[3px] text-footnote",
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
