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
 * iOS-style segmented control with radiogroup semantics (APG radio pattern,
 * same as the /book date and time radios): ONE Tab stop per group (the checked
 * segment, or the first enabled one), Left/Right/Up/Down move AND select with
 * wrap-around, Home / End jump to the ends; disabled segments are skipped.
 * Every segment is a 44px-tall hit area (DESIGN.md --target-min).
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
        // Equal-width segments sized to the widest label. The track keeps its
        // 2px horizontal inset; vertically every segment button is a full 44px
        // box (md fills the 44px track, sm overhangs its 36px track by 4px each
        // side) and the visible pill is drawn inside it, so the look is unchanged
        // while the real hit area meets the 44px minimum.
        "max-w-full grid-flow-col auto-cols-fr items-stretch rounded-sm bg-fill px-0.5",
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
              "group relative inline-flex min-h-11 min-w-11 items-center justify-center px-3.5",
              "whitespace-nowrap font-medium text-text-primary",
              size === "md"
                ? "text-subhead focus-visible:-outline-offset-2"
                : "-my-1 text-footnote focus-visible:-outline-offset-4",
              option.disabled && !disabled && "opacity-45",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-0 rounded-[8px]",
                "transition-[background-color,box-shadow] duration-[var(--duration-fast)] ease-standard",
                size === "md" ? "inset-y-0.5" : "inset-y-1.5",
                selected
                  ? "bg-segment-selected shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]"
                  : !isDisabled && "group-hover:bg-fill-strong",
              )}
            />
            <span className={cn("relative min-w-0 truncate", selected && "font-semibold")}>
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
