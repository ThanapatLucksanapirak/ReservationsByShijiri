"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Button, Sheet, TextField } from "@/components/ui";
import { cn } from "@/lib/ui";
import { parseLocalDate, weekdayOf } from "@/lib/domain/time";
import type { LocalDate, PublicHours } from "@/lib/domain/types";
import { dayLong, isClosedDay, stripDates } from "./text";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface DateStripProps {
  today: LocalDate;
  lastBookable: LocalDate;
  hours: PublicHours[];
  value: LocalDate;
  onChange: (date: LocalDate) => void;
  labelledBy: string;
}

/**
 * Horizontal radiogroup of the next 14 location-zone days (one tab stop,
 * arrows / Home / End move and select), plus "More dates" (calendar sheet).
 */
export function DateStrip({ today, lastBookable, hours, value, onChange, labelledBy }: DateStripProps) {
  const base = stripDates(today, lastBookable, 14);
  const dates = base.includes(value) || value < today || value > lastBookable ? base : [...base, value];
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [picked, setPicked] = useState<string>(value);
  const [pickError, setPickError] = useState<string | null>(null);

  const selectable = dates.map((d) => !isClosedDay(d, hours));
  const current = Math.max(0, dates.indexOf(value));

  function move(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = -1;
    const step = (from: number, dir: 1 | -1) => {
      for (let j = from + dir; j >= 0 && j < dates.length; j += dir) if (selectable[j]) return j;
      return -1;
    };
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = step(i, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = step(i, -1);
    else if (e.key === "Home") next = step(-1, 1);
    else if (e.key === "End") next = step(dates.length, -1);
    else return;
    e.preventDefault();
    if (next >= 0) {
      onChange(dates[next]);
      refs.current[next]?.focus();
    }
  }

  return (
    <>
      <div
        role="radiogroup"
        aria-labelledby={labelledBy}
        // The strip bleeds to the screen edge only so it can scroll; padding-inline AND
        // scroll-padding keep the first chip on the 20px gutter (snap-start otherwise snaps
        // it to x=0, stress-07 / design-04).
        className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-2 overflow-x-auto px-5 pb-1.5 pt-0.5 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {dates.map((d, i) => {
          const { month, day } = parseLocalDate(d);
          const closed = !selectable[i];
          const checked = d === value;
          const showMonth = i === 0 || day === 1;
          const isToday = d === today;
          return (
            <button
              key={d}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-disabled={closed || undefined}
              aria-label={`${isToday ? "Today, " : ""}${dayLong(d)}${closed ? ", closed" : ""}`}
              tabIndex={i === current ? 0 : -1}
              onClick={() => {
                if (!closed) onChange(d);
              }}
              onKeyDown={(e) => move(e, i)}
              className={cn(
                "flex min-h-[76px] w-[60px] shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5",
                "transition-colors duration-[var(--duration-fast)]",
                checked
                  ? "bg-accent text-text-on-accent"
                  : closed
                    ? "cursor-default bg-transparent text-text-tertiary shadow-[inset_0_0_0_1px_var(--separator)]"
                    : "bg-fill text-text-primary hover:bg-fill-strong",
              )}
            >
              <span
                className={cn(
                  "text-caption font-semibold uppercase tracking-[0.04em]",
                  checked ? "text-text-on-accent opacity-85" : "text-text-secondary",
                )}
              >
                {isToday ? "Today" : DOW[weekdayOf(d)]}
              </span>
              <span className="tabular text-title-3">{day}</span>
              <span
                className={cn(
                  "min-h-4 text-caption",
                  checked ? "text-text-on-accent opacity-85" : "text-text-secondary",
                )}
              >
                {closed ? "Closed" : showMonth ? MON[month - 1] : ""}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setPicked(value);
            setPickError(null);
            setMoreOpen(true);
          }}
          className="flex min-h-[76px] w-[76px] shrink-0 snap-start items-center justify-center rounded-md px-2 text-center text-subhead font-semibold text-accent shadow-[inset_0_0_0_1px_var(--separator-strong)] hover:bg-fill"
        >
          More dates
        </button>
      </div>

      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Choose a date"
        size="sm"
        footer={
          <Button
            fullWidth
            size="lg"
            onClick={() => {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(picked) || picked < today || picked > lastBookable) {
                setPickError(`Choose a date between ${dayLong(today)} and ${dayLong(lastBookable)}.`);
                return;
              }
              if (isClosedDay(picked, hours)) {
                setPickError(`We're closed on ${dayLong(picked)}. Choose another day.`);
                return;
              }
              onChange(picked);
              setMoreOpen(false);
            }}
          >
            Done
          </Button>
        }
      >
        <div className="px-5 pb-4">
          <TextField
            label="Date"
            type="date"
            data-autofocus
            min={today}
            max={lastBookable}
            value={picked}
            onChange={(e) => {
              setPicked(e.target.value);
              setPickError(null);
            }}
            hint={`Online booking is open until ${dayLong(lastBookable)}.`}
            error={pickError ?? undefined}
          />
        </div>
      </Sheet>
    </>
  );
}
