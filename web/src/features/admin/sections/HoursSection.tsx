"use client";

import { useCallback } from "react";
import { Banner, Button, Field, Icon, SegmentedControl, Switch, TextField } from "@/components/ui";
import { formatDuration, formatLocalTime, formatWeekdays, isLocalTime, minutesToTime, timeToMinutes } from "@/lib/domain/time";
import type { FieldErrors, ID, LocationConfig, ServicePeriod } from "@/lib/domain/types";
import { EditorCard, OptionalNumberInput, SectionFrame, WeekdayChips } from "../parts";
import { fieldId, newTempId, selectHours } from "../model";
import { useConfigSection } from "../useConfigSection";

const INTERVALS = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
] as const;

function newPeriod(locationId: ID, existing: readonly ServicePeriod[]): ServicePeriod {
  return {
    id: newTempId("sp"),
    locationId,
    name: existing.length === 0 ? "Dinner" : "New service",
    weekdays: [1, 2, 3, 4, 5, 6, 0],
    opensAt: "17:00",
    closesAt: "23:00",
    firstSeating: "17:00",
    lastSeating: "21:00",
    slotIntervalMin: 15,
    maxCoversPerSlot: null,
    maxPartiesPerSlot: null,
    active: true,
  };
}

/** "Guests can book 5:00 PM – 9:00 PM, every 15 min (17 times)." */
function seatingSummary(p: ServicePeriod): string | null {
  if (![p.firstSeating, p.lastSeating].every(isLocalTime) || !(p.slotIntervalMin > 0)) return null;
  const first = timeToMinutes(p.firstSeating);
  const last = timeToMinutes(p.lastSeating);
  if (last < first) return null;
  const count = Math.floor((last - first) / p.slotIntervalMin) + 1;
  return `Guests can book ${formatLocalTime(p.firstSeating)} – ${formatLocalTime(p.lastSeating)}, every ${p.slotIntervalMin} min (${count} ${count === 1 ? "time" : "times"}).`;
}

/** Informational: the last party with the longest turn stays past closing. */
function longTurnNote(p: ServicePeriod, cfg: LocationConfig): string | null {
  if (![p.lastSeating, p.closesAt].every(isLocalTime) || cfg.turnTimeRules.length === 0) return null;
  const longest = Math.max(...cfg.turnTimeRules.map((r) => r.minutes));
  const end = timeToMinutes(p.lastSeating) + longest;
  if (end <= timeToMinutes(p.closesAt)) return null;
  return `Last seating ${formatLocalTime(p.lastSeating)} + ${formatDuration(longest)} turn = the party may stay until ${formatLocalTime(minutesToTime(end % 1440))}. Closing is ${formatLocalTime(p.closesAt)}.`;
}

function hoursExtraErrors(draft: ServicePeriod[]): FieldErrors {
  const e: FieldErrors = {};
  draft.forEach((p, i) => {
    if (isLocalTime(p.opensAt) && isLocalTime(p.closesAt) && timeToMinutes(p.closesAt) <= timeToMinutes(p.opensAt)) {
      e[`servicePeriods[${i}].closesAt`] = `${p.name || "This service"}: closing must be after opening. Service past midnight isn't supported yet; close at 11:59 PM at the latest.`;
    }
    if (isLocalTime(p.lastSeating) && isLocalTime(p.closesAt) && timeToMinutes(p.lastSeating) > timeToMinutes(p.closesAt)) {
      e[`servicePeriods[${i}].lastSeating`] = `Last seating must be before closing (${formatLocalTime(p.closesAt)}).`;
    }
    if (p.slotIntervalMin !== 15 && p.slotIntervalMin !== 30) e[`servicePeriods[${i}].slotIntervalMin`] = "Choose 15 or 30 minutes.";
  });
  return e;
}

export function HoursSection({ locationId }: { locationId: ID }) {
  const s = useConfigSection(locationId, "hours", selectHours, { ordered: true, extraErrors: hoursExtraErrors });
  const { draft, setDraft, errors, config } = s;

  const update = useCallback(
    (index: number, patch: Partial<ServicePeriod>) =>
      setDraft((list) => list.map((p, i) => (i === index ? { ...p, ...patch } : p))),
    [setDraft],
  );

  return (
    <SectionFrame
      locationId={locationId}
      slug="hours"
      state={s}
      loading={!draft || !config}
      loadError={s.loadError}
      actions={
        <Button variant="tinted" leading={<Icon name="plus" size={18} />} onClick={() => setDraft((list) => [...list, newPeriod(locationId, list)])}>
          Add service period
        </Button>
      }
    >
      {draft && config && (
        <>
          {draft.length === 0 && (
            <Banner tone="warning" title="No service periods">
              Guests can&apos;t book until you add at least one.
            </Banner>
          )}
          {draft.map((p, i) => {
            const k = (f: keyof ServicePeriod) => `servicePeriods[${i}].${f}`;
            const summary = seatingSummary(p);
            const note = longTurnNote(p, config);
            const titleId = `sp-title-${i}`;
            return (
              <EditorCard key={p.id} aria-labelledby={titleId} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id={titleId} className="text-title-3 text-text-primary">
                    {p.name.trim() || "Untitled service"}
                    <span className="ml-2 text-subhead font-normal text-text-secondary">{formatWeekdays(p.weekdays)}</span>
                  </h2>
                  <div className="flex items-center gap-2">
                    <Switch aria-label={`${p.name || "Service"} active`} checked={p.active} onChange={(v) => update(i, { active: v })} />
                    <span className="w-14 text-subhead text-text-secondary">{p.active ? "On" : "Off"}</span>
                    <Button
                      variant="plainDestructive"
                      size="sm"
                      leading={<Icon name="trash" size={16} />}
                      onClick={() => setDraft((list) => list.filter((_, j) => j !== i))}
                      aria-label={`Delete ${p.name || "service period"}`}
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                <TextField id={fieldId(k("name"))} label="Name" value={p.name} onChange={(e) => update(i, { name: e.target.value })} error={errors[k("name")]} />

                <Field label="Open on" error={errors[k("weekdays")]} htmlFor={fieldId(k("weekdays"))}>
                  <WeekdayChips
                    id={fieldId(k("weekdays"))}
                    label={`Days for ${p.name || "this service"}`}
                    value={p.weekdays}
                    onChange={(days) => update(i, { weekdays: days })}
                  />
                </Field>

                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <TextField id={fieldId(k("opensAt"))} type="time" step={900} label="Opens" value={p.opensAt} onChange={(e) => update(i, { opensAt: e.target.value })} error={errors[k("opensAt")]} className="tabular" />
                  <TextField id={fieldId(k("firstSeating"))} type="time" step={900} label="First seating" value={p.firstSeating} onChange={(e) => update(i, { firstSeating: e.target.value })} error={errors[k("firstSeating")]} className="tabular" />
                  <TextField id={fieldId(k("lastSeating"))} type="time" step={900} label="Last seating" value={p.lastSeating} onChange={(e) => update(i, { lastSeating: e.target.value })} error={errors[k("lastSeating")]} className="tabular" />
                  <TextField id={fieldId(k("closesAt"))} type="time" step={900} label="Closes" value={p.closesAt} onChange={(e) => update(i, { closesAt: e.target.value })} error={errors[k("closesAt")]} className="tabular" />
                </div>
                <p className="-mt-2 text-footnote text-text-secondary">
                  Opens ≤ first seating ≤ last seating ≤ closes. Service past midnight isn&apos;t supported yet.
                  {summary && <span className="tabular block pt-1 text-text-primary">{summary}</span>}
                </p>
                {note && (
                  <p className="tabular flex items-start gap-1.5 rounded-sm bg-fill px-3 py-2 text-footnote text-text-secondary">
                    <Icon name="info" size={14} className="mt-0.5 shrink-0" />
                    {note} Fine for long dinners; hosts see it on the floor.
                  </p>
                )}

                <Field label="Time slots every" error={errors[k("slotIntervalMin")]} htmlFor={fieldId(k("slotIntervalMin"))}>
                  <SegmentedControl
                    id={fieldId(k("slotIntervalMin"))}
                    aria-label={`Time slots every, ${p.name || "service"}`}
                    options={INTERVALS}
                    value={p.slotIntervalMin}
                    onChange={(v) => update(i, { slotIntervalMin: v })}
                    className="w-full max-w-[320px]"
                  />
                </Field>

                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Most covers per slot" optional htmlFor={fieldId(k("maxCoversPerSlot"))} error={errors[k("maxCoversPerSlot")]} hint="Guests (not parties) that can start in one time slot. Leave blank for no limit.">
                    <OptionalNumberInput id={fieldId(k("maxCoversPerSlot"))} value={p.maxCoversPerSlot} onChange={(v) => update(i, { maxCoversPerSlot: v })} placeholder="No limit" />
                  </Field>
                  <Field label="Most parties per slot" optional htmlFor={fieldId(k("maxPartiesPerSlot"))} error={errors[k("maxPartiesPerSlot")]} hint="Keeps the kitchen from getting every order at once. Leave blank for no limit.">
                    <OptionalNumberInput id={fieldId(k("maxPartiesPerSlot"))} value={p.maxPartiesPerSlot} onChange={(v) => update(i, { maxPartiesPerSlot: v })} placeholder="No limit" />
                  </Field>
                </div>
              </EditorCard>
            );
          })}
          <p className="px-4 text-footnote text-text-secondary">
            Changes apply to bookings made after saving. Existing reservations keep their times.
          </p>
        </>
      )}
    </SectionFrame>
  );
}
