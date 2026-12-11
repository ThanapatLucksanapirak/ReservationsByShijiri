"use client";

import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Banner, Button, Icon, Skeleton, useToast } from "@/components/ui";
import { formatDuration, formatTime, isApiError, useTableSuggestions } from "@/lib/client";
import type { TableCandidate, TableUnavailableDetails } from "@/lib/domain/types";
import { cn } from "@/lib/ui";
import {
  candidateKey,
  classifySeatResult,
  finishByMs,
  isNearFit,
  reasonLine,
  shortLine,
  untilText,
  type SeatResult,
} from "./model";

export interface SeatOptionsProps {
  locationId: string;
  partySize: number;
  timeZone: string;
  /** "walkin": "Seat now at T6"; "waitlist": "Seat at T6". */
  mode: "walkin" | "waitlist";
  enabled?: boolean;
  /** Performs the seat; throw ApiError to show the conflict. */
  onSeat: (c: TableCandidate, allowShort: boolean) => Promise<void>;
  /** Rendered under the "fits" result (e.g. the optional Name field). */
  fitsExtra?: ReactNode;
  /** Walk-in: the inline waitlist form when only short tables / nothing fits. Receives the secondary seat button. */
  renderWaitlist?: (secondary: ReactNode | null, result: SeatResult) => ReactNode;
  /** Shown under the seat button and disables seating (e.g. the entry left the list). */
  disabledReason?: string | null;
  /** One-line result summary for a parent's polite live region. */
  onSummary?: (summary: string) => void;
  /**
   * W2: a short table within this many minutes of a full turn is offered first as
   * "Seat at T6 · finish by 8:00" (above the waitlist form). Omit or 0: off.
   */
  nearFitMin?: number;
  /** Reset buffer (finish-by time = next booking minus this). */
  bufferMin?: number;
  /** Controlled pick (candidateKey), e.g. from a table tapped on the floor. */
  pickedKey?: string | null;
  onPickedKey?: (key: string | null) => void;
}

interface Conflict {
  key: string;
  message: string;
  canAllowShort: boolean;
  minutesAvailable: number | null;
}

/**
 * List-style table choice for seating a party NOW (walk-in or waitlist), from /api/tables/suggest.
 * Honest about short stays; handles TABLE_UNAVAILABLE (another device was faster) with a refreshed
 * list and, where the API allows, a "Seat anyway" retry with allowShort.
 */
export function SeatOptions({
  locationId,
  partySize,
  timeZone,
  mode,
  enabled = true,
  onSeat,
  fitsExtra,
  renderWaitlist,
  disabledReason,
  onSummary,
  nearFitMin = 0,
  bufferMin = 0,
  pickedKey,
  onPickedKey,
}: SeatOptionsProps) {
  const toast = useToast();
  const sugg = useTableSuggestions(locationId, partySize, { enabled });
  const result = classifySeatResult(sugg.data);
  const [ownPick, setOwnPick] = useState<string | null>(null);
  const picked = pickedKey !== undefined ? pickedKey : ownPick;
  const setPicked = (key: string | null) => {
    setOwnPick(key);
    onPickedKey?.(key);
  };
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const headingId = useId();

  const options: TableCandidate[] =
    result.kind === "fits" ? [result.best, ...result.alternatives] : result.kind === "short" ? result.short : [];
  const selected = options.find((c) => candidateKey(c) === picked) ?? options[0] ?? null;
  const turnMin = sugg.data?.durationMin ?? 120;
  const summary = !sugg.data
    ? ""
    : result.kind === "fits"
      ? `${result.best.label} is free for ${partySize} for the full turn.`
      : result.kind === "short"
        ? isNearFit(result.short[0], sugg.data.durationMin, nearFitMin)
          ? `${result.short[0].label} is free for ${partySize}, ${sugg.data.durationMin - (result.short[0].minutesAvailable ?? 0)} min short of a full turn.`
          : `No table for ${partySize} for the full turn. ${result.short.length} free for a shorter stay.`
        : `No table for ${partySize} right now.`;
  useEffect(() => {
    if (summary) onSummary?.(summary);
  }, [summary, onSummary]);

  async function seat(c: TableCandidate, allowShort: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      await onSeat(c, allowShort);
      setConflict(null);
    } catch (e) {
      if (isApiError(e, "TABLE_UNAVAILABLE")) {
        const d = e.details as TableUnavailableDetails | undefined;
        setConflict({
          key: candidateKey(c),
          message: e.message,
          canAllowShort: !!d?.canAllowShort,
          minutesAvailable: d?.minutesAvailable ?? null,
        });
        toast.warning(`${c.label} just changed`, d?.canAllowShort ? "It's free, but not for the full turn." : "Pick another table.");
        void sugg.refresh();
      } else if (isApiError(e)) {
        toast.error("Not seated", e.message);
      } else {
        toast.error("That change didn't save. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (!sugg.data) {
    if (sugg.error) {
      return (
        <Banner
          tone="error"
          title="Couldn't check the tables."
          action={
            <Button variant="plain" onClick={() => void sugg.refresh()}>
              Try again
            </Button>
          }
        >
          {sugg.error.message}
        </Banner>
      );
    }
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <span className="sr-only" role="status">
          Checking tables for {partySize}
        </span>
        <Skeleton shape="block" height={50} className="rounded-md" />
        <Skeleton width="70%" height={18} />
      </div>
    );
  }

  const conflictFor = (c: TableCandidate | null) => (c && conflict && conflict.key === candidateKey(c) ? conflict : null);
  const activeConflict = conflictFor(selected);

  const conflictBanner = activeConflict ? (
    <Banner tone="warning" title={activeConflict.message}>
      {activeConflict.canAllowShort && activeConflict.minutesAvailable !== null
        ? `They'd have ${formatDuration(activeConflict.minutesAvailable)} at ${selected?.label}.`
        : "The list below is up to date."}
    </Banner>
  ) : null;

  const disabled = !!disabledReason;

  if (result.kind === "fits" && selected) {
    const shortRetry = activeConflict?.canAllowShort;
    return (
      <div className="flex flex-col gap-4">
        <p id={headingId} className="sr-only">
          Tables free for the full turn
        </p>
        {options.length > 1 && (
          <ChoiceChips
            labelledBy={headingId}
            options={options}
            selected={selected}
            onPick={(c) => {
              setPicked(candidateKey(c));
              setConflict(null);
            }}
            render={(c) => (
              <>
                <span className="font-semibold">{c.label}</span>
                <span className="text-text-secondary"> · {untilText(c, timeZone)}</span>
              </>
            )}
          />
        )}
        {conflictBanner}
        <div className="flex flex-col gap-1.5">
          <Button
            size="lg"
            fullWidth
            loading={busy}
            disabled={disabled}
            onClick={() => void seat(selected, !!shortRetry)}
          >
            {shortRetry ? `Seat at ${selected.label} anyway` : mode === "walkin" ? `Seat now at ${selected.label}` : `Seat at ${selected.label}`}
          </Button>
          <p className="tabular px-1 text-footnote text-text-secondary">{reasonLine(selected)}</p>
          {disabledReason && <p className="px-1 text-footnote text-warning-text">{disabledReason}</p>}
        </div>
        {fitsExtra}
      </div>
    );
  }

  if (result.kind === "short" && selected && isNearFit(selected, turnMin, nearFitMin)) {
    // W2: a near fit is the answer, not a failure. Seat first, the waitlist below.
    const by = finishByMs(selected, bufferMin);
    const byText = by === null ? "" : ` · finish by ${formatTime(by, timeZone).replace(/ [AP]M$/, "")}`;
    const have = selected.minutesAvailable ?? 0;
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Button size="lg" fullWidth loading={busy} disabled={disabled} onClick={() => void seat(selected, true)}>
            Seat at {selected.label}
            {byText}
          </Button>
          <p className="tabular px-1 text-footnote text-text-secondary">
            They&apos;d have {formatDuration(have)} of a {formatDuration(turnMin)} turn
            {selected.freeUntil ? `. ${selected.label} is booked at ${formatTime(selected.freeUntil, timeZone)}.` : "."}
          </p>
          {disabledReason && <p className="px-1 text-footnote text-warning-text">{disabledReason}</p>}
        </div>
        {options.length > 1 && (
          <ChoiceRows
            options={options}
            selected={selected}
            onPick={(c) => {
              setPicked(candidateKey(c));
              setConflict(null);
            }}
            render={(c) => shortLine(c, timeZone, turnMin)}
            label="Tables free for a shorter stay"
          />
        )}
        {conflictBanner}
        {renderWaitlist ? renderWaitlist(null, result) : null}
      </div>
    );
  }

  if (result.kind === "short" && selected) {
    const secondary = (
      <Button
        variant="gray"
        size="lg"
        fullWidth
        loading={busy}
        disabled={disabled}
        onClick={() => void seat(selected, true)}
      >
        Seat at {selected.label} anyway
      </Button>
    );
    return (
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-headline">No table for {partySize} for the full {formatDuration(turnMin)} turn</p>
          <p className="text-subhead text-text-secondary">These are free now but booked later:</p>
        </div>
        <ChoiceRows
          options={options}
          selected={selected}
          onPick={(c) => {
            setPicked(candidateKey(c));
            setConflict(null);
          }}
          render={(c) => shortLine(c, timeZone, turnMin)}
          label="Tables free for a shorter stay"
        />
        {conflictBanner}
        {renderWaitlist ? renderWaitlist(secondary, result) : secondary}
        {disabledReason && <p className="px-1 text-footnote text-warning-text">{disabledReason}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-headline">No table for {partySize} right now</p>
      {renderWaitlist ? (
        renderWaitlist(null, result)
      ) : (
        <p className="text-subhead text-text-secondary">
          Every table that seats {partySize} is in use or booked. Try again when a table clears.
        </p>
      )}
    </div>
  );
}

interface ChoiceProps {
  options: TableCandidate[];
  selected: TableCandidate;
  onPick: (c: TableCandidate) => void;
  render: (c: TableCandidate) => ReactNode;
}

/** Arrow-key radio behaviour shared by chips and rows. */
function useRadioKeys(options: TableCandidate[], selected: TableCandidate, onPick: (c: TableCandidate) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const i = options.findIndex((o) => candidateKey(o) === candidateKey(selected));
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % options.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + options.length) % options.length;
    if (next < 0) return;
    e.preventDefault();
    onPick(options[next]);
    const group = e.currentTarget;
    requestAnimationFrame(() => group.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus());
  };
}

function ChoiceChips({ options, selected, onPick, render, labelledBy }: ChoiceProps & { labelledBy: string }) {
  const onKey = useRadioKeys(options, selected, onPick);
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-wrap gap-2" onKeyDown={onKey}>
      {options.map((c) => {
        const on = candidateKey(c) === candidateKey(selected);
        return (
          <button
            key={candidateKey(c)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onPick(c)}
            className={cn(
              "tabular inline-flex min-h-11 items-center gap-1 rounded-full px-4 text-subhead outline-none transition-colors duration-[var(--duration-fast)] focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
              on ? "bg-accent-tint text-accent ring-2 ring-accent ring-inset" : "bg-fill text-text-primary hover:bg-fill-hover",
            )}
          >
            {on && <Icon name="check" size={15} strokeWidth={2.25} />}
            {render(c)}
          </button>
        );
      })}
    </div>
  );
}

function ChoiceRows({ options, selected, onPick, render, label }: ChoiceProps & { label: string }) {
  const onKey = useRadioKeys(options, selected, onPick);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKey}
      className="overflow-hidden rounded-[12px] bg-[var(--group-bg)]"
    >
      {options.map((c, i) => {
        const on = candidateKey(c) === candidateKey(selected);
        return (
          <button
            key={candidateKey(c)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onPick(c)}
            className={cn(
              "tabular relative flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left text-subhead outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:-outline-offset-[3px]",
              i > 0 && "before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator before:content-['']",
              on ? "bg-accent-tint" : "hover:bg-[var(--group-hover)]",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                on ? "border-accent bg-accent text-text-on-accent" : "border-separator-strong",
              )}
            >
              {on && <Icon name="check" size={12} strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1 text-text-primary">{render(c)}</span>
          </button>
        );
      })}
    </div>
  );
}
