"use client";

import { useCallback } from "react";
import { formatDuration } from "@/lib/domain/time";
import type { BookingRules, ID } from "@/lib/domain/types";
import { Group, NumberRow, SectionFrame } from "../parts";
import { selectBooking } from "../model";
import { useConfigSection } from "../useConfigSection";

type RuleKey = Exclude<keyof BookingRules, "locationId">;

const ok = (n: number) => Number.isFinite(n) && n >= 0;
const atSeven = (min: number) => {
  const total = 19 * 60 + min;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

interface RowSpec {
  key: RuleKey;
  label: string;
  unit: string;
  help: (v: number, all: BookingRules) => string;
}

const ONLINE: RowSpec[] = [
  { key: "bookingWindowDays", label: "Booking window", unit: "days", help: (v) => (ok(v) ? `Guests can book up to ${v} ${v === 1 ? "day" : "days"} ahead.` : "How far ahead guests can book.") },
  { key: "minPartySize", label: "Smallest party", unit: "guests", help: (v) => (ok(v) ? `Online booking starts at a party of ${v}.` : "The smallest party that can book online.") },
  {
    key: "maxOnlinePartySize",
    label: "Largest party online",
    unit: "guests",
    help: (v) => (ok(v) ? `Parties of ${v + 1} or more are asked to call you.` : "Larger parties are asked to call."),
  },
  {
    key: "sameDayCutoffMin",
    label: "Same-day cutoff",
    unit: "min",
    help: (v) => (!ok(v) ? "When online booking stops before a time." : v === 0 ? "Guests can book right up to the time." : `Online booking stops ${formatDuration(v)} before each time.`),
  },
  {
    key: "bufferMin",
    label: "Buffer between parties",
    unit: "min",
    help: (v) => (!ok(v) ? "Reset time after each party." : v === 0 ? "The next party can sit as soon as the turn ends." : `Each table gets ${formatDuration(v)} to reset after a turn.`),
  },
];

const TIMING: RowSpec[] = [
  { key: "lateAlertMin", label: "Late after", unit: "min", help: (v) => (ok(v) ? `A 7:00 PM party is marked late at ${atSeven(v)}.` : "When the host sees a party as late.") },
  {
    key: "noShowGraceMin",
    label: "No-show prompt after",
    unit: "min",
    help: (v) => (ok(v) ? `The host is asked about a 7:00 PM no-show at ${atSeven(v)}. Nothing is automatic.` : "When the host is asked about a no-show."),
  },
  {
    key: "overTurnAlertMin",
    label: "Over-turn alert after",
    unit: "min",
    help: (v) => (ok(v) ? `A table is flagged ${formatDuration(v)} after its turn should have ended.` : "When a long-running table is flagged."),
  },
  {
    key: "holdReleaseMin",
    label: "Release held tables",
    unit: "min",
    help: (v) => (ok(v) ? `An unused hold is released ${formatDuration(v)} before it starts, so the table can be booked.` : "When an unused hold is released."),
  },
  {
    key: "conflictLookaheadMin",
    label: "Conflict look-ahead",
    unit: "min",
    help: (v) => (ok(v) ? `Warn the host when a seated table may run into a booking in the next ${formatDuration(v)}.` : "How far ahead to look for clashes."),
  },
  {
    key: "arrivedWaitAlertMin",
    label: "Waiting at the stand",
    unit: "min",
    help: (v) => (ok(v) ? `The host is told when an arrived party has waited ${formatDuration(v)} without a table.` : "When an arrived party has waited too long."),
  },
  {
    key: "nearFitMin",
    label: "Walk-in near fit",
    unit: "min",
    help: (v) =>
      ok(v)
        ? v === 0
          ? "Walk-ins are only offered tables free for the full turn."
          : `A walk-in is offered a table that is up to ${formatDuration(v)} short of a full turn, with the time they need to finish by.`
        : "How short of a full turn a walk-in table may be.",
  },
  {
    key: "waitlistNotifyGraceMin",
    label: "Waitlist reply time",
    unit: "min",
    help: (v) => (ok(v) ? `A notified waitlist guest has ${formatDuration(v)} to come back before the host is prompted.` : "How long a notified guest has to reply."),
  },
];

export function BookingRulesSection({ locationId }: { locationId: ID }) {
  const s = useConfigSection(locationId, "booking", selectBooking);
  const { draft, setDraft, errors } = s;
  const set = useCallback((key: RuleKey, value: number) => setDraft((d) => ({ ...d, [key]: value })), [setDraft]);

  const rows = (specs: RowSpec[]) =>
    draft &&
    specs.map((spec) => (
      <NumberRow
        key={spec.key}
        label={spec.label}
        unit={spec.unit}
        help={<span className="tabular">{spec.help(draft[spec.key], draft)}</span>}
        value={draft[spec.key]}
        onChange={(v) => set(spec.key, v)}
        errorKey={`bookingRules.${spec.key}`}
        errors={errors}
      />
    ));

  return (
    <SectionFrame locationId={locationId} slug="booking" state={s} loading={!draft} loadError={s.loadError}>
      {draft && (
        <>
          <Group header="Online booking" footer="Staff can still book any party, any time between opening and last seating, from the host stand.">
            {rows(ONLINE)}
          </Group>
          <Group header="Timing rules" footer="These alerts appear on the host stand only. Nothing is sent to guests automatically.">
            {rows(TIMING)}
          </Group>
        </>
      )}
    </SectionFrame>
  );
}
