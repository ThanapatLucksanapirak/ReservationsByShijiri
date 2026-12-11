"use client";

import { useId } from "react";
import { cn } from "@/lib/ui/cn";
import { Icon } from "./Icon";
import { MockBadge } from "./MockBadge";

export interface LocationOption {
  id: string;
  name: string;
  isMock?: boolean;
}

export interface LocationSwitcherProps {
  locations: readonly LocationOption[];
  /** Selected location id. */
  value: string;
  onChange: (locationId: string) => void;
  /** Accessible label. Default "Location". */
  label?: string;
  /** Show the label text above the control (sidebar) instead of sr-only. */
  showLabel?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Also show a yellow "Mock" badge next to the control. Default false
   *  (mock locations already read "Name (mock)" in the list). */
  showMockBadge?: boolean;
  className?: string;
}

/**
 * PRESENTATIONAL location picker (no data fetching). A styled native <select>,
 * so it is fully keyboard / screen-reader / touch friendly.
 */
export function LocationSwitcher({
  locations,
  value,
  onChange,
  label = "Location",
  showLabel = false,
  disabled = false,
  fullWidth = false,
  showMockBadge = false,
  className,
}: LocationSwitcherProps) {
  const id = useId();
  const current = locations.find((l) => l.id === value);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", fullWidth && "w-full", className)}>
      <label
        htmlFor={id}
        className={cn(
          showLabel
            ? "px-1 text-footnote font-medium uppercase tracking-wide text-label-2"
            : "sr-only",
        )}
      >
        {label}
      </label>
      <div className="flex min-w-0 items-center gap-2">
        <span className={cn("relative inline-flex min-w-0", fullWidth && "flex-1")}>
          <Icon
            name="map-pin"
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent"
          />
          <select
            id={id}
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            className={cn(
              "min-h-11 w-full min-w-0 max-w-[260px] appearance-none truncate rounded-full bg-fill py-2 pl-9 pr-9",
              "text-subhead font-semibold text-label transition-colors duration-200 hover:bg-fill-hover",
              "disabled:opacity-45",
              fullWidth && "max-w-none",
            )}
          >
            {locations.length === 0 && <option value="">No locations</option>}
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
                {location.isMock ? " (mock)" : ""}
              </option>
            ))}
          </select>
          <Icon
            name="chevron-down"
            size={14}
            strokeWidth={2.5}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-label-2"
          />
        </span>
        {showMockBadge && current?.isMock && <MockBadge />}
      </div>
    </div>
  );
}
