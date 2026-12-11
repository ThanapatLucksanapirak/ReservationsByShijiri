"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/ui/cn";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
  /** Plain-text name when `label` is not text (icon only). */
  ariaLabel?: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group (or use aria-labelledby). */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  fullWidth?: boolean;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * iOS-style segmented control with radiogroup semantics.
 * Arrow keys move AND select (roving tabindex); Home / End jump to the ends.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  fullWidth = false,
  size = "md",
  disabled = false,
  className,
  id,
  ...aria
}: SegmentedControlProps<T>) {
  const autoId = useId();
  const groupId = id ?? autoId;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndex = options.findIndex((o) => o.value === value);
  const tabbableIndex =
    selectedIndex >= 0 && !options[selectedIndex].disabled
      ? selectedIndex
      : options.findIndex((o) => !o.disabled);

  function move(from: number, delta: 1 | -1 | "first" | "last") {
    const enabled = options
      .map((o, i) => (o.disabled ? -1 : i))
      .filter((i) => i >= 0);
    if (enabled.length === 0) return;
    let next: number;
    if (delta === "first") next = enabled[0];
    else if (delta === "last") next = enabled[enabled.length - 1];
    else {
      const pos = enabled.indexOf(from);
      next = enabled[(pos + delta + enabled.length) % enabled.length];
    }
    refs.current[next]?.focus();
    if (options[next].value !== value) onChange(options[next].value);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        move(index, 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        move(index, -1);
        break;
      case "Home":
        event.preventDefault();
        move(index, "first");
        break;
      case "End":
        event.preventDefault();
        move(index, "last");
        break;
    }
  }

  return (
    <div
      id={groupId}
      role="radiogroup"
      aria-disabled={disabled || undefined}
      className={cn(
        // equal-width segments sized to the widest label
        "max-w-full grid-flow-col auto-cols-fr items-stretch rounded-sm bg-fill p-0.5",
        fullWidth ? "grid w-full" : "inline-grid",
        size === "md" ? "min-h-11" : "min-h-9",
        disabled && "opacity-45",
        className,
      )}
      {...aria}
    >
      {options.map((option, index) => {
        const selected = index === selectedIndex;
        const isDisabled = disabled || !!option.disabled;
        return (
          <button
            key={String(option.value)}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.ariaLabel}
            disabled={isDisabled}
            tabIndex={index === tabbableIndex ? 0 : -1}
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "relative inline-flex min-w-0 items-center justify-center gap-1.5 rounded-[8px] px-3.5",
              "whitespace-nowrap font-medium transition-[background-color,box-shadow,color] duration-[var(--duration-fast)] ease-standard",
              // 44px hit area even though the track is inset by 2px
              "after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
              size === "md" ? "text-subhead" : "text-footnote after:-inset-y-1",
              selected
                ? "bg-segment-selected font-semibold text-text-primary shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]"
                : "text-text-primary hover:bg-fill-strong",
              option.disabled && !disabled && "opacity-45",
            )}
          >
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
