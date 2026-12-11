"use client";

import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/ui/cn";

export interface SwitchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role" | "value"> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible label to the left; or pass aria-label / aria-labelledby. */
  label?: ReactNode;
  description?: ReactNode;
}

/** On/off toggle (role="switch"). Space / Enter toggle it. */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  { checked, onChange, label, description, disabled, className, id, onClick, ...rest },
  ref,
) {
  const autoId = useId();
  const switchId = id ?? autoId;
  const labelId = `${switchId}-label`;
  const descId = `${switchId}-desc`;
  const control = (
    <button
      ref={ref}
      id={switchId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={label ? labelId : rest["aria-labelledby"]}
      aria-describedby={description ? descId : rest["aria-describedby"]}
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onChange(!checked);
      }}
      className={cn(
        "relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full",
        "transition-colors duration-[var(--duration-fast)] ease-standard",
        // Visual stays 51x31 (iOS); the ::after expander makes the hit area 51x45.
        "after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-['']",
        checked ? "bg-status-available" : "bg-switch-off",
        disabled && "opacity-45",
        !label && className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none inline-block size-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)]",
          "transition-transform duration-200 ease-ios",
          checked ? "translate-x-[22px]" : "translate-x-[2px]",
        )}
      />
    </button>
  );
  if (!label) return control;
  // The whole row is a <label> for the switch, so tapping the text (or anywhere
  // in the row) toggles it; clicks on the switch itself are not doubled because
  // label activation ignores clicks that land on its labelled control.
  return (
    <label
      htmlFor={switchId}
      className={cn(
        "flex min-h-11 items-center justify-between gap-4",
        disabled ? "cursor-default" : "cursor-pointer",
        className,
      )}
    >
      <span className="flex min-w-0 flex-col py-1.5">
        <span id={labelId} className="text-body text-label">
          {label}
        </span>
        {description && (
          <span id={descId} className="text-subhead text-label-2">
            {description}
          </span>
        )}
      </span>
      {control}
    </label>
  );
});
