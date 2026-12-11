"use client";

import type { Ref } from "react";
import { Button, Icon, Spinner } from "@/components/ui";
import { cn } from "@/lib/ui";
import type { ID, TableCandidate } from "@/lib/domain/types";
import type { SeatBarState, SeatIntent } from "./seatModel";

export interface SeatBarProps {
  intent: SeatIntent;
  name: string;
  partySize: number;
  state: SeatBarState | null;
  loading: boolean;
  pending: boolean;
  /** Other predefined entries for the tapped table, or the best suggestion when the pick is blocked. */
  alternatives: TableCandidate[];
  error: string | null;
  onPick: (tableIds: ID[]) => void;
  onCancel: () => void;
  onConfirm: () => void;
  confirmRef: Ref<HTMLButtonElement>;
}

const withStop = (t: string) => (t && !/[.!?)]$/.test(t) ? `${t}.` : t);

/** Floating bar under the floor while seating / moving. Never covers the tables (it sits in its own slot). */
export function SeatBar({
  intent,
  name,
  partySize,
  state,
  loading,
  pending,
  alternatives,
  error,
  onPick,
  onCancel,
  onConfirm,
  confirmRef,
}: SeatBarProps) {
  const title = `${intent === "seat" ? "Seat" : "Move"} ${name} · ${partySize}`;
  const tone = state?.tone ?? "ok";
  return (
    <div
      role="group"
      aria-label={intent === "seat" ? "Seat mode" : "Move mode"}
      data-seat-bar=""
      className="flex w-full items-center gap-3 rounded-[16px] bg-bg-elevated-2 px-4 py-2.5 shadow-elev-2 ring-1 ring-separator"
    >
      <div className="min-w-0 flex-1">
        <p className="tabular truncate text-headline">{title}</p>
        <p
          className={cn(
            "line-clamp-2 text-footnote",
            error ? "text-danger-text" : tone === "tight" ? "text-warning-text" : tone === "blocked" ? "text-text-secondary" : "text-text-secondary",
          )}
        >
          {loading && !state ? (
            <span className="inline-flex items-center gap-1.5">
              <Spinner size={14} label={null} /> Finding the best tables…
            </span>
          ) : (
            <>
              {tone === "tight" && !error && <Icon name="alert" size={13} strokeWidth={2.2} className="mr-1 inline align-[-2px]" />}
              {withStop(error ?? state?.reason ?? "")}
              {!error && " Or tap any table."}
            </>
          )}
        </p>
      </div>
      {alternatives.length > 0 && (
        <div className="hidden shrink-0 items-center gap-1.5 min-[1100px]:flex">
          {alternatives.slice(0, 2).map((c) => (
            <Button key={c.label} variant="gray" size="sm" onClick={() => onPick(c.tableIds)}>
              Use {c.label}
            </Button>
          ))}
        </div>
      )}
      <Button variant="gray" size="sm" onClick={onCancel}>
        Cancel
      </Button>
      <Button
        ref={confirmRef as Ref<HTMLButtonElement | HTMLAnchorElement>}
        variant="filled"
        size="sm"
        loading={pending}
        disabled={!state || state.disabled}
        onClick={onConfirm}
        className="min-w-[132px]"
      >
        {state?.buttonLabel ?? (intent === "seat" ? "Seat" : "Move")}
      </Button>
    </div>
  );
}
