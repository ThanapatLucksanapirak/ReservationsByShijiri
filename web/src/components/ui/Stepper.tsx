"use client";

import { cn } from "@/lib/ui/cn";
import { Icon } from "./Icon";

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** What is being counted, e.g. "Party size". Used in accessible names. */
  label: string;
  /** Text for the value, e.g. (n) => `${n} guests`. Default: the number. */
  formatValue?: (value: number) => string;
  disabled?: boolean;
  size?: "md" | "lg";
  className?: string;
  id?: string;
}

/**
 * − value + control. The value is announced politely when it changes.
 * At a bound the button becomes aria-disabled (it keeps keyboard focus).
 */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  step = 1,
  label,
  formatValue,
  disabled = false,
  size = "md",
  className,
  id,
}: StepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const atMin = value <= min;
  const atMax = value >= max;
  const text = formatValue ? formatValue(value) : String(value);
  const buttonClasses = cn(
    "inline-flex shrink-0 items-center justify-center rounded-full bg-fill text-text-primary",
    "transition-[background-color,opacity,transform] duration-[var(--duration-fast)] ease-standard hover:bg-fill-strong active:scale-95",
    "disabled:pointer-events-none disabled:opacity-35 aria-disabled:opacity-35 aria-disabled:cursor-default aria-disabled:active:scale-100",
    size === "lg" ? "size-[52px]" : "size-11",
  );
  return (
    <div
      id={id}
      role="group"
      aria-label={label}
      className={cn("inline-flex items-center gap-3", disabled && "opacity-45", className)}
    >
      <button
        type="button"
        className={buttonClasses}
        aria-label={`Decrease ${label.toLowerCase()}`}
        disabled={disabled}
        aria-disabled={atMin || undefined}
        onClick={() => {
          if (!atMin) onChange(clamp(value - step));
        }}
      >
        <Icon name="minus" size={20} strokeWidth={2.25} />
      </button>
      <output
        aria-live="polite"
        aria-atomic="true"
        className={cn(
          "tabular min-w-[2.5ch] text-center font-semibold text-label",
          size === "lg" ? "text-title-1" : "text-title-3",
        )}
      >
        {text}
      </output>
      <button
        type="button"
        className={buttonClasses}
        aria-label={`Increase ${label.toLowerCase()}`}
        disabled={disabled}
        aria-disabled={atMax || undefined}
        onClick={() => {
          if (!atMax) onChange(clamp(value + step));
        }}
      >
        <Icon name="plus" size={20} strokeWidth={2.25} />
      </button>
    </div>
  );
}
