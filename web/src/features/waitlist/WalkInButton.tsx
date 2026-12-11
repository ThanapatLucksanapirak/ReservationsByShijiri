"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Button, Icon, Sheet, Stepper, TextField, useToast } from "@/components/ui";
import { actions, useStaffSnapshot } from "@/lib/client";
import { cn } from "@/lib/ui";
import { LiveQuoteLine, MAX_WAITLIST_PARTY, WaitlistForm } from "./WaitlistForm";
import { SeatOptions } from "./SeatOptions";

const SIZES = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** Filled "Walk-in" button that opens the walk-in sheet (host-admin.md 1.9). */
export function WalkInButton({ locationId }: { locationId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button leading={<Icon name="plus" size={18} />} onClick={() => setOpen(true)} aria-haspopup="dialog">
        Walk-in
      </Button>
      <WalkInSheet locationId={locationId} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function WalkInSheet({ locationId, open, onClose }: { locationId: string; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} size="sm" title="Walk-in" description="Choose the party size. Tables update live.">
      <WalkInBody locationId={locationId} onDone={onClose} />
    </Sheet>
  );
}

function WalkInBody({ locationId, onDone }: { locationId: string; onDone: () => void }) {
  const toast = useToast();
  const { data: snap } = useStaffSnapshot(locationId);
  const tz = snap?.config.location.timeZone ?? "America/New_York";
  const [size, setSize] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [waitlistInstead, setWaitlistInstead] = useState(false);
  const [summary, setSummary] = useState("");
  const sizeLabelId = useId();
  const radios = useRef<(HTMLButtonElement | null)[]>([]);

  function choose(n: number, focus: boolean) {
    setSize(n);
    setWaitlistInstead(false);
    if (focus) radios.current[n - 1]?.focus();
  }

  // Keys 1-8 anywhere in the sheet (not while typing): select AND move focus to that radio.
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement;
    if (t.closest("input, textarea, select, [contenteditable=true]")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-8]$/.test(e.key)) {
      e.preventDefault();
      choose(Number(e.key), true);
    }
  }

  // APG radio group: one Tab stop (the checked radio, else "2"); arrows move and select.
  function onRadioKey(e: KeyboardEvent<HTMLButtonElement>, n: number) {
    let next = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = n === SIZES.length ? 1 : n + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = n === 1 ? SIZES.length : n - 1;
    else if (e.key === "Home") next = 1;
    else if (e.key === "End") next = SIZES.length;
    else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      choose(n, false);
      return;
    }
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    choose(next, true);
  }
  const tabStop = size !== null && size <= SIZES.length ? size : 2;

  const form = (secondary: React.ReactNode | null, showQuote = false) =>
    size ? (
      <div className="flex flex-col gap-3">
        {showQuote && (
          <div className="-mt-3">
            <LiveQuoteLine locationId={locationId} partySize={size} />
          </div>
        )}
        <p className="text-footnote font-semibold text-text-secondary">Add to the waitlist</p>
        <WaitlistForm
          key={size}
          locationId={locationId}
          timeZone={tz}
          mode="add"
          fixedPartySize={size}
          autoFocusName={false}
          secondary={secondary}
          onDone={() => onDone()}
        />
      </div>
    ) : null;

  return (
    <div className="flex flex-col gap-5" onKeyDown={onKey}>
      <p className="sr-only" role="status" aria-live="polite">
        {summary}
      </p>
      <div className="flex flex-col gap-2">
        <p id={sizeLabelId} className="text-footnote font-semibold text-text-secondary">
          Party size
        </p>
        <div role="radiogroup" aria-labelledby={sizeLabelId} className="grid grid-cols-4 gap-2">
          {SIZES.map((n) => {
            const on = size === n;
            return (
              <button
                key={n}
                ref={(el) => {
                  radios.current[n - 1] = el;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${n} ${n === 1 ? "guest" : "guests"}`}
                tabIndex={n === tabStop ? 0 : -1}
                data-autofocus={n === tabStop ? true : undefined}
                onKeyDown={(e) => onRadioKey(e, n)}
                onClick={() => choose(n, false)}
                className={cn(
                  "tabular h-14 rounded-[12px] text-title-3 font-semibold outline-none transition-colors duration-[var(--duration-fast)] focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
                  on ? "bg-accent text-text-on-accent" : "bg-fill text-text-primary hover:bg-fill-hover",
                )}
              >
                {n}
              </button>
            );
          })}
        </div>
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-subhead text-text-secondary">Larger party, 9 to {MAX_WAITLIST_PARTY}</span>
          <Stepper
            label="Larger party size"
            value={size !== null && size > SIZES.length ? size : SIZES.length}
            formatValue={(n) => (n > SIZES.length ? String(n) : "9+")}
            min={SIZES.length}
            max={MAX_WAITLIST_PARTY}
            onChange={(n) => choose(n, false)}
          />
        </div>
      </div>

      {size === null ? (
        <p className="text-subhead text-text-secondary">Tap a size to see the best table. Keys 1–8 work too.</p>
      ) : (
        <section aria-label={`Result for ${size}`} className="flex flex-col gap-4">
          {waitlistInstead ? (
            <>
              {form(
                <Button variant="plain" size="lg" fullWidth onClick={() => setWaitlistInstead(false)}>
                  Back to tables
                </Button>,
              )}
            </>
          ) : (
            <SeatOptions
              key={size}
              locationId={locationId}
              partySize={size}
              timeZone={tz}
              mode="walkin"
              onSummary={setSummary}
              onSeat={async (c, allowShort) => {
                await actions.walkIn.seat({
                  locationId,
                  partySize: size,
                  tableIds: c.tableIds,
                  name: name.trim() || undefined,
                  allowShort: allowShort || undefined,
                });
                toast.success(`${name.trim() || "Walk-in"} · ${size} seated at ${c.label}`);
                onDone();
              }}
              fitsExtra={
                <>
                  <TextField
                    label="Name"
                    optional
                    placeholder="Walk-in"
                    value={name}
                    maxLength={60}
                    autoComplete="off"
                    onChange={(e) => setName(e.target.value)}
                  />
                  <Button variant="plain" fullWidth onClick={() => setWaitlistInstead(true)}>
                    Add to waitlist instead
                  </Button>
                </>
              }
              renderWaitlist={(secondary, result) => form(secondary, result.kind === "none")}
            />
          )}
        </section>
      )}
    </div>
  );
}
