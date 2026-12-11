"use client";

import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Banner, Button, Field, GroupedList, Icon, Skeleton, TextField, type GroupedListProps, type TextFieldProps } from "@/components/ui";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { useStaffSnapshot } from "@/lib/client";
import { weekdayName } from "@/lib/domain/time";
import type { FieldErrors, ID, Weekday } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";
import {
  WEEK_MON_FIRST,
  centsToDollarsInput,
  fieldId,
  intToInput,
  parseDollars,
  parseIntInput,
  parseOptionalInt,
  sectionInfo,
  toggleWeekday,
  type SectionSlug,
} from "./model";
import { SaveBar } from "./SaveBar";
import type { SaveState } from "./useConfigSection";

// ------------------------------------------------------------ section frame

export interface SectionFrameProps {
  locationId: ID;
  slug: SectionSlug;
  /** Content width: forms are narrow (760), the floor editor is full. */
  width?: "narrow" | "full";
  actions?: ReactNode;
  state?: SaveState;
  loading?: boolean;
  loadError?: string | null;
  children?: ReactNode;
}

/** Large title + lead + (narrow screens) Back link, the body, and the save bar. */
export function SectionFrame({ locationId, slug, width = "narrow", actions, state, loading, loadError, children }: SectionFrameProps) {
  const info = sectionInfo(slug)!;
  const snap = useStaffSnapshot(locationId);
  const name = snap.data?.config.location.name ?? "Location";
  return (
    <div data-admin-section={slug} className="flex min-w-0 flex-col">
      <PageHeader
        title={info.title}
        subtitle={info.lead}
        actions={actions}
        eyebrow={
          <Link
            href={`/admin/locations/${locationId}`}
            className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-sm px-1 text-callout font-normal text-accent lg:hidden"
          >
            <Icon name="chevron-left" size={18} strokeWidth={2.25} />
            {name}
          </Link>
        }
      />
      <PageBody width={width === "narrow" ? "narrow" : "full"} className={width === "narrow" ? "max-w-[808px]" : undefined}>
        {loadError && !snap.data ? (
          <Banner tone="error" title="Couldn't load these settings">
            {loadError}
          </Banner>
        ) : loading ? (
          <SectionSkeleton />
        ) : (
          <>
            {state?.stale && (
              <Banner
                tone="info"
                title="These settings were changed on another device"
                action={
                  <Button variant="plain" size="sm" onClick={state.discard}>
                    Load latest
                  </Button>
                }
              >
                Your edits are still here. Saving replaces the other version; Load latest throws your edits away.
              </Banner>
            )}
            {state?.attempted && <ErrorSummary errors={state.errors} />}
            {children}
            {state && <SaveBar state={state} />}
          </>
        )}
      </PageBody>
    </div>
  );
}

function SectionSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only" role="status">
        Loading settings
      </span>
      <Skeleton height={44} />
      <Skeleton height={180} shape="block" />
      <Skeleton height={120} shape="block" />
    </div>
  );
}

/** True when `key`'s message is already shown next to its field or group in the section. */
function isShownInline(root: ParentNode, key: string): boolean {
  const esc = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(key) : key.replace(/["\\]/g, "\\$&");
  if (root.querySelector(`[data-error-key~="${esc}"]`)) return true;
  // Field / TextField render their message at `${controlId}-error` (hidden while empty).
  const fieldMsg = document.getElementById(`${fieldId(key)}-error`);
  return !!fieldMsg && !fieldMsg.classList.contains("hidden") && (fieldMsg.textContent ?? "").trim() !== "";
}

/**
 * Page-level error summary. Each problem is shown once: a message that is
 * already rendered next to its field (or group) is NOT repeated here; the
 * save bar's "N things need fixing · Show" jumps to those. The summary lists
 * only problems that have no inline home on screen (e.g. a collapsed card, a
 * table that isn't selected, or a server message for a field this section
 * doesn't render), each with a jump link when the control exists.
 */
export function ErrorSummary({ errors }: { errors: FieldErrors }) {
  const ref = useRef<HTMLDivElement>(null);
  const [unplaced, setUnplaced] = useState<[string, string][] | null>(null);
  // Runs after every render (inline messages can appear without `errors`
  // changing, e.g. a card expands or a table is selected). The equality check
  // below stops it from re-rendering more than once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const root = ref.current?.closest("[data-admin-section]") ?? document;
    const next = Object.entries(errors).filter(([key]) => !isShownInline(root, key));
    setUnplaced((prev) =>
      prev && prev.length === next.length && prev.every(([k, m], i) => next[i][0] === k && next[i][1] === m) ? prev : next,
    );
  });
  const entries = unplaced ?? [];
  const more = entries.length < Object.keys(errors).length ? " more" : "";
  return (
    <div ref={ref} data-error-summary="" className={entries.length === 0 ? "contents" : undefined}>
      {entries.length > 0 && (
        <Banner tone="error" title={entries.length === 1 ? `1${more} thing needs fixing` : `${entries.length}${more} things need fixing`}>
          <ul className="mt-1 flex flex-col">
            {entries.map(([key, message]) => (
              <li key={key}>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center text-left underline-offset-2 hover:underline"
                  onClick={() => {
                    const el = document.getElementById(fieldId(key)) ?? document.querySelector<HTMLElement>(`[data-error-key~="${key}"]`);
                    if (el) {
                      el.scrollIntoView({ block: "center" });
                      el.focus();
                    }
                  }}
                >
                  {message}
                </button>
              </li>
            ))}
          </ul>
        </Banner>
      )}
    </div>
  );
}

/** Inline error for a whole group (not tied to one input). */
export function GroupError({ message, errorKey }: { message?: string; errorKey: string }) {
  if (!message) return null;
  return (
    <p data-error-key={errorKey} tabIndex={-1} className="flex items-start gap-1 px-4 pt-2 text-footnote font-medium text-danger-text">
      <Icon name="alert" size={14} className="mt-0.5" />
      <span>{message}</span>
    </p>
  );
}

// ------------------------------------------------------------------- inputs

type InputBase = Omit<TextFieldProps, "value" | "onChange" | "type" | "label" | "error">;

/** Whole-number input (text + numeric keypad; empty or junk -> NaN so validation reports it). */
export function NumberInput({
  value,
  onChange,
  className,
  ...rest
}: InputBase & { value: number; onChange: (value: number) => void }) {
  return (
    <TextField
      {...rest}
      inputMode="numeric"
      autoComplete="off"
      value={intToInput(value)}
      onChange={(e) => onChange(parseIntInput(e.target.value))}
      className={cn("tabular", className)}
    />
  );
}

/** Optional whole number: empty = null ("no limit"). */
export function OptionalNumberInput({
  value,
  onChange,
  className,
  ...rest
}: InputBase & { value: number | null; onChange: (value: number | null) => void }) {
  return (
    <TextField
      {...rest}
      inputMode="numeric"
      autoComplete="off"
      value={intToInput(value)}
      onChange={(e) => onChange(parseOptionalInt(e.target.value))}
      className={cn("tabular", className)}
    />
  );
}

/** Dollars typed, cents stored. Keeps the raw text while typing ("12."). */
export function MoneyInput({
  cents,
  onChange,
  className,
  ...rest
}: InputBase & { cents: number; onChange: (cents: number) => void }) {
  const [text, setText] = useState(() => centsToDollarsInput(cents));
  const [last, setLast] = useState(cents);
  if (!Object.is(cents, last)) {
    setLast(cents);
    const parsed = parseDollars(text);
    if (!Object.is(parsed ?? Number.NaN, cents)) setText(centsToDollarsInput(cents));
  }
  return (
    <TextField
      {...rest}
      inputMode="decimal"
      autoComplete="off"
      leading={<span className="text-body text-text-secondary">$</span>}
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        const parsed = parseDollars(next);
        const value = parsed ?? Number.NaN;
        setLast(value);
        onChange(value);
      }}
      className={cn("tabular", className)}
    />
  );
}

/**
 * A settings row: label (+ plain-language effect sentence) on the left, a
 * compact number input with its unit on the right, error under it.
 */
export function NumberRow({
  label,
  help,
  unit,
  value,
  onChange,
  errorKey,
  errors,
  inputLabel,
}: {
  label: ReactNode;
  help?: ReactNode;
  unit?: string;
  value: number;
  onChange: (value: number) => void;
  errorKey: string;
  errors: FieldErrors;
  /** Accessible name when `label` is not plain text. */
  inputLabel?: string;
}) {
  const id = fieldId(errorKey);
  return (
    <li className="relative px-4 py-2.5 before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator first:before:hidden">
      <Field label={label} hint={help} error={errors[errorKey]} htmlFor={id} layout="row">
        <span className="flex items-center gap-2">
          <span className="block w-[96px]">
            <NumberInput id={id} value={value} onChange={onChange} className="text-right" aria-label={inputLabel} />
          </span>
          {unit && <span className="w-9 text-subhead text-text-secondary">{unit}</span>}
        </span>
      </Field>
    </li>
  );
}

/** Mon..Sun toggle chips with text (aria-pressed). */
export function WeekdayChips({
  value,
  onChange,
  label,
  id,
  invalid,
}: {
  value: readonly Weekday[];
  onChange: (days: Weekday[]) => void;
  label: string;
  id?: string;
  invalid?: boolean;
}) {
  return (
    <div id={id} role="group" aria-label={label} className="flex flex-wrap gap-1.5" data-invalid={invalid || undefined}>
      {WEEK_MON_FIRST.map((day) => {
        const on = value.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(toggleWeekday(value, day))}
            className={cn(
              "min-h-11 min-w-[52px] rounded-full px-3 text-subhead font-semibold transition-colors duration-[var(--duration-fast)]",
              on ? "bg-accent text-text-on-accent" : "bg-fill text-text-primary hover:bg-fill-strong",
            )}
          >
            {/* Visible "Mon" first so the accessible name ("Mon, Monday") contains the visible label (WCAG 2.5.3). */}
            {weekdayName(day)}
            <span className="sr-only">, {weekdayName(day, "long")}</span>
          </button>
        );
      })}
    </div>
  );
}

/** A labelled card used for one row of a repeating editor (service period, rule). */
export function EditorCard({ children, className, ...rest }: { children: ReactNode; className?: string; "aria-label"?: string; "aria-labelledby"?: string }) {
  return (
    <section {...rest} className={cn("rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)] md:p-5", className)}>
      {children}
    </section>
  );
}

// ------------------------------------------------------------ grouped list

/**
 * GroupedList with an h2 caption. Section pages have the page h1 directly
 * above, so the shared GroupedList's h3 caption skips a level (axe
 * heading-order). Same look; the caption is the group's accessible name.
 */
export function Group({ header, headerAction, className, ...rest }: Omit<GroupedListProps, "header" | "aria-label"> & { header: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("w-full", className)}>
      <div className="flex min-h-8 items-end justify-between gap-3 px-4 pb-1.5">
        <h2 id={id} className="text-footnote font-semibold text-text-secondary">
          {header}
        </h2>
        {headerAction}
      </div>
      <GroupedList {...rest} />
    </section>
  );
}
