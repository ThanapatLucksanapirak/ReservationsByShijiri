"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, Icon, IconButton, Stepper, TextField, useToast } from "@/components/ui";
import { actions, useStaffSnapshot } from "@/lib/client";
import { cn } from "@/lib/ui";
import { LiveQuoteLine, MAX_WAITLIST_PARTY, WaitlistForm } from "./WaitlistForm";
import { SeatOptions } from "./SeatOptions";
import { walkInDefaultName } from "./model";

const SIZES = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export interface WalkInButtonProps {
  locationId: string;
  /**
   * Host stand: the dashboard owns the panel (rail push on iPad, popover on laptop) and
   * passes `open` / `onToggle` / `popover`. Without them the button manages its own popover.
   */
  open?: boolean;
  onToggle?: () => void;
  /** Rendered anchored under the button (laptop popover, 420 px). */
  popover?: ReactNode;
}

/**
 * Filled "Walk-in" button (host-admin.md 1.9). Never a centred modal: the walk-in opens next to
 * the floor (rail push on iPad, a 420 px popover by the button on laptop) so the floor with its
 * seat-mode rank rings stays visible.
 */
export function WalkInButton({ locationId, open: openProp, onToggle, popover }: WalkInButtonProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = onToggle !== undefined;
  const open = controlled ? !!openProp : ownOpen;
  const toggle = controlled ? onToggle : () => setOwnOpen((x) => !x);
  const panel = controlled ? popover : ownOpen ? <WalkInPanel locationId={locationId} onClose={() => setOwnOpen(false)} /> : null;
  return (
    <div className="relative shrink-0">
      <Button
        leading={<Icon name="plus" size={18} />}
        onClick={toggle}
        aria-expanded={open}
        aria-keyshortcuts="W"
        data-walkin-button=""
      >
        Walk-in
      </Button>
      {panel && <WalkInPopover>{panel}</WalkInPopover>}
    </div>
  );
}

/** Non-modal popover anchored under the Walk-in button. The page behind stays live (no dim). */
function WalkInPopover({ children }: { children: ReactNode }) {
  return (
    <div className="absolute right-0 top-[calc(100%+8px)] z-40 flex max-h-[calc(100dvh-140px)] w-[420px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[16px] bg-bg-elevated-2 shadow-elev-3 ring-1 ring-separator">
      {children}
    </div>
  );
}

export interface WalkInPanelProps {
  locationId: string;
  onClose: () => void;
  /** The chosen size (the host floor shows rank rings for it). */
  onPartySize?: (size: number | null) => void;
  /** Controlled table pick (candidateKey), e.g. a table tapped on the floor. */
  pickedKey?: string | null;
  onPickedKey?: (key: string | null) => void;
}

/**
 * The walk-in flow as a panel with its own title bar: in the host rail (iPad) or in the
 * popover (laptop). Esc closes it; focus starts on the party size.
 */
export function WalkInPanel({ locationId, onClose, onPartySize, pickedKey, onPickedKey }: WalkInPanelProps) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>("[data-autofocus]");
    first?.focus();
  }, []);
  return (
    <section
      ref={ref}
      role="region"
      aria-labelledby={titleId}
      data-walkin-panel=""
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="hairline-b flex min-h-[52px] shrink-0 items-center gap-2 px-4">
        <h2 id={titleId} className="flex-1 text-headline">
          Walk-in
        </h2>
        <IconButton icon="x" variant="gray" aria-label="Close walk-in" onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pt-4">
        <WalkInBody
          locationId={locationId}
          onDone={onClose}
          onPartySize={onPartySize}
          pickedKey={pickedKey}
          onPickedKey={onPickedKey}
        />
      </div>
    </section>
  );
}

/** @deprecated Kept for older imports: the walk-in is a panel now (WalkInPanel), never a centred sheet. */
export function WalkInSheet({ locationId, open, onClose }: { locationId: string; open: boolean; onClose: () => void }) {
  return open ? (
    <WalkInPopover>
      <WalkInPanel locationId={locationId} onClose={onClose} />
    </WalkInPopover>
  ) : null;
}

function WalkInBody({
  locationId,
  onDone,
  onPartySize,
  pickedKey,
  onPickedKey,
}: {
  locationId: string;
  onDone: () => void;
  onPartySize?: (size: number | null) => void;
  pickedKey?: string | null;
  onPickedKey?: (key: string | null) => void;
}) {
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
    onPartySize?.(n);
    onPickedKey?.(null);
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
              nearFitMin={snap?.config.bookingRules.nearFitMin ?? 15}
              bufferMin={snap?.config.bookingRules.bufferMin ?? 0}
              pickedKey={pickedKey}
              onPickedKey={onPickedKey}
              onSeat={async (c, allowShort) => {
                const who = name.trim() || walkInDefaultName(size, c.label);
                const visit = await actions.walkIn.seat({
                  locationId,
                  partySize: size,
                  tableIds: c.tableIds,
                  name: who,
                  allowShort: allowShort || undefined,
                });
                toast({
                  title: `${who} seated at ${c.label}.`,
                  tone: "success",
                  duration: 8000,
                  action: {
                    label: "Undo",
                    kind: "undo",
                    onClick: () =>
                      void actions.visit
                        .unseat(visit.id)
                        .then(() => toast.info(`${c.label} is free again.`))
                        .catch(() => toast.error("Couldn't undo the walk-in.")),
                  },
                });
                onDone();
              }}
              fitsExtra={
                <>
                  <TextField
                    label="Name"
                    optional
                    placeholder={`Walk-in · ${size}`}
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
