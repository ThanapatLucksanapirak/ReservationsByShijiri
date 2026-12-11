"use client";

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/ui/cn";
import { Icon } from "./Icon";

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  /** Visible label (clicking it toggles the box). */
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
}

/** Native checkbox with a 44px row hit area. Unchecked unless you say so. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, error, className, id, disabled, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descId = `${inputId}-desc`;
  const errorId = `${inputId}-error`;
  const describedBy =
    [rest["aria-describedby"], error ? errorId : null, description ? descId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className={cn("flex flex-col", className)}>
      <label
        htmlFor={inputId}
        className={cn(
          "flex min-h-11 items-start gap-3 py-2.5",
          disabled ? "opacity-45" : "cursor-pointer",
        )}
      >
        <span className="relative mt-px flex size-[22px] shrink-0 items-center justify-center">
          <input
            ref={ref}
            id={inputId}
            type="checkbox"
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            {...rest}
            aria-describedby={describedBy}
            className={cn(
              "peer size-[22px] appearance-none rounded-[7px] border-[1.5px] border-control-border bg-surface",
              "transition-colors duration-200 checked:border-accent-solid checked:bg-accent-solid",
              "aria-[invalid=true]:border-red-solid",
              !disabled && "cursor-pointer",
            )}
          />
          <Icon
            name="check"
            size={16}
            strokeWidth={3}
            className="pointer-events-none absolute text-on-accent opacity-0 peer-checked:opacity-100"
          />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-body text-label">{label}</span>
          {description && (
            <span id={descId} className="text-subhead text-label-2">
              {description}
            </span>
          )}
        </span>
      </label>
      <p
        id={errorId}
        aria-live="polite"
        className={cn("pl-[34px] text-footnote font-medium text-red-text", !error && "hidden")}
      >
        {error}
      </p>
    </div>
  );
});
