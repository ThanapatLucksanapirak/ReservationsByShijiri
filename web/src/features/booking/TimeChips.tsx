"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/ui";
import type { SlotOption } from "@/lib/domain/types";
import { SLOT_REASON_LONG, slotReasonShort } from "./text";

/** Time-slot chip: 48px tall, "7:30" + "PM", tabular; unavailable = disabled with a visible reason word. */
export function TimeChip({
  slot,
  checked,
  onSelect,
  tabIndex,
  onKeyDown,
  chipRef,
  tag,
  onCard = false,
}: {
  slot: SlotOption;
  checked: boolean;
  onSelect: () => void;
  tabIndex?: number;
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
  chipRef?: (el: HTMLButtonElement | null) => void;
  /** Small extra word, e.g. "Current". */
  tag?: string;
  /** Chip sits on an inset card (gets an elevated fill). */
  onCard?: boolean;
}) {
  const [time, meridiem] = slot.label.split(" ");
  const unavailable = !slot.available;
  const reason = unavailable ? slotReasonShort(slot.reason) || "Unavailable" : null;
  const longReason = unavailable && slot.reason ? SLOT_REASON_LONG[slot.reason] : "unavailable";
  return (
    <button
      ref={chipRef}
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={unavailable}
      aria-label={
        unavailable ? `${slot.label}, unavailable: ${longReason}` : tag ? `${slot.label}, ${tag.toLowerCase()}` : slot.label
      }
      tabIndex={unavailable ? -1 : tabIndex}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn(
        "tabular flex min-h-12 min-w-0 flex-col items-center justify-center rounded-sm px-1 py-1 leading-none",
        // Keep a focused chip clear of the sticky Continue bar on phones (usability-07).
        "max-md:scroll-mb-40",
        "transition-colors duration-[var(--duration-fast)]",
        checked
          ? "bg-accent text-text-on-accent"
          : unavailable
            ? "cursor-default bg-transparent text-text-secondary shadow-[inset_0_0_0_1px_var(--separator)]"
            : onCard
              ? "bg-bg-elevated text-text-primary shadow-[var(--shadow-1)] hover:bg-fill-strong"
              : "bg-fill text-text-primary hover:bg-fill-strong",
      )}
    >
      <span className="flex items-baseline gap-[3px]">
        <span className={cn("text-headline", unavailable && "font-normal")}>{time}</span>
        <span
          className={cn(
            "text-footnote font-medium",
            checked ? "text-text-on-accent opacity-85" : "text-text-secondary",
          )}
        >
          {meridiem}
        </span>
      </span>
      {reason || tag ? (
        <span
          className={cn(
            "mt-1 text-caption",
            checked ? "text-text-on-accent opacity-85" : "text-text-secondary",
          )}
        >
          {reason ?? tag}
        </span>
      ) : null}
    </button>
  );
}

export interface TimeGridProps {
  slots: SlotOption[];
  value: string | null; // startsAt
  onChange: (slot: SlotOption) => void;
  label: string;
  /** startsAt of the guest's current booking (manage page). */
  currentStartsAt?: string | null;
  onCard?: boolean;
  className?: string;
}

/** One radiogroup of chips (one tab stop; arrows move focus; Space / Enter select). */
export function TimeGrid({ slots, value, onChange, label, currentStartsAt, onCard, className }: TimeGridProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = slots.map((s) => s.available);
  const selectedIdx = slots.findIndex((s) => s.startsAt === value && s.available);
  const firstEnabled = enabled.indexOf(true);
  const tabStop = selectedIdx >= 0 ? selectedIdx : firstEnabled;

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const find = (from: number, dir: 1 | -1) => {
      for (let j = from + dir; j >= 0 && j < slots.length; j += dir) if (enabled[j]) return j;
      return -1;
    };
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = find(i, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = find(i, -1);
    else if (e.key === "Home") next = find(-1, 1);
    else if (e.key === "End") next = find(slots.length, -1);
    else return;
    e.preventDefault();
    if (next >= 0) refs.current[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("grid grid-cols-[repeat(auto-fill,minmax(max(6rem,22%),1fr))] gap-2", className)}
    >
      {slots.map((s, i) => (
        <TimeChip
          key={s.startsAt}
          slot={s}
          checked={s.startsAt === value && s.available}
          onSelect={() => onChange(s)}
          tabIndex={i === tabStop ? 0 : -1}
          onKeyDown={(e) => onKeyDown(e, i)}
          chipRef={(el) => {
            refs.current[i] = el;
          }}
          tag={currentStartsAt && s.startsAt === currentStartsAt ? "Current" : undefined}
          onCard={onCard}
        />
      ))}
    </div>
  );
}
