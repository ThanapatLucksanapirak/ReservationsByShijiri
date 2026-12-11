"use client";

import { useCallback, useMemo } from "react";
import { Button, Field, Icon, IconButton, Stepper, Switch } from "@/components/ui";
import { formatDuration, formatLocalTime, minutesToTime } from "@/lib/domain/time";
import type { FieldErrors, ID, LocationConfig, TurnTimeRule } from "@/lib/domain/types";
import { MAX_PARTY_SIZE } from "@/lib/domain/validation";
import { Group, GroupError, NumberInput, SectionFrame } from "../parts";
import { fieldId, largestSeatable, newTempId, nextTurnRange, partiesPhrase, selectTurnTimes, validateTurnRanges } from "../model";
import { useConfigSection } from "../useConfigSection";

const EXAMPLE_START = 19 * 60; // 7:00 PM

function turnExtraErrors(draft: TurnTimeRule[], cfg: LocationConfig): FieldErrors {
  const e: FieldErrors = {};
  for (const issue of validateTurnRanges(draft, largestSeatable(cfg))) {
    const key = issue.index === null ? "turnTimeRules" : `turnTimeRules[${issue.index}].range`;
    if (!e[key]) e[key] = issue.message;
  }
  return e;
}

/**
 * validateConfig reports coverage problems once for the whole list
 * ("Turn times must start at a party of 1."), while validateTurnRanges pins
 * the same problem to the row it belongs to ("Nothing covers a party of 1–2.").
 * Keep the specific row message and drop the generic one so the problem is
 * shown (and counted) once.
 */
function turnRefineErrors(errors: FieldErrors): FieldErrors {
  const hasRowIssue = Object.keys(errors).some((k) => k.startsWith("turnTimeRules["));
  if (!hasRowIssue || !("turnTimeRules" in errors)) return errors;
  const rest = { ...errors };
  delete rest["turnTimeRules"];
  return rest;
}

export function TurnTimesSection({ locationId }: { locationId: ID }) {
  const s = useConfigSection(locationId, "turn-times", selectTurnTimes, { extraErrors: turnExtraErrors, refineErrors: turnRefineErrors });
  const { draft, setDraft, errors, config } = s;

  const update = useCallback(
    (id: ID, patch: Partial<TurnTimeRule>) => setDraft((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r))),
    [setDraft],
  );
  // Show rows sorted by party size; keep each row's index in the draft for error keys.
  const rows = useMemo(
    () => (draft ? draft.map((r, index) => ({ r, index })).sort((a, b) => (a.r.minParty || 0) - (b.r.minParty || 0)) : []),
    [draft],
  );
  const largest = config ? largestSeatable(config) : 1;
  // validateConfig's own message for the whole list (the detailed row messages come from validateTurnRanges).
  const listError = errors["turnTimeRules"];

  return (
    <SectionFrame locationId={locationId} slug="turn-times" state={s} loading={!draft || !config} loadError={s.loadError}>
      {draft && config && (
        <>
          <Group
            header="Turn time by party size"
            footer="Longer turns mean fewer tables per night, but no rushing. Most tasting-menu rooms seat each table once or twice."
            headerAction={
              <Button
                variant="plain"
                size="sm"
                leading={<Icon name="plus" size={16} />}
                onClick={() =>
                  setDraft((list) => [...list, { id: newTempId("turn"), locationId, ...nextTurnRange(list) }])
                }
              >
                Add range
              </Button>
            }
          >
            {rows.map(({ r, index }, pos) => {
              const isLast = pos === rows.length - 1;
              const openEnded = r.maxParty >= MAX_PARTY_SIZE;
              const example = Math.min(Number.isFinite(r.maxParty) && !openEnded ? r.maxParty : r.minParty, MAX_PARTY_SIZE);
              const until = minutesToTime((EXAMPLE_START + (Number.isFinite(r.minutes) ? r.minutes : 0)) % 1440);
              const rangeKey = `turnTimeRules[${index}].range`;
              const minKey = `turnTimeRules[${index}].minParty`;
              const maxKey = `turnTimeRules[${index}].maxParty`;
              const minutesKey = `turnTimeRules[${index}].minutes`;
              const rangeError = errors[rangeKey] ?? errors[minKey] ?? errors[maxKey];
              const minutesError = errors[minutesKey];
              // The row shows one message; tag it with the key(s) it stands for so the
              // page summary doesn't repeat it. A second, different problem on the same
              // row stays untagged and is listed in the summary instead of being hidden.
              const shownMessage = rangeError ?? minutesError;
              const shownKeys = [rangeKey, minKey, maxKey, minutesKey].filter((k) => errors[k] && errors[k] === shownMessage);
              return (
                <li
                  key={r.id}
                  className="relative flex flex-col gap-3 px-4 py-3.5 before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-separator first:before:hidden"
                >
                  <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                    <Field label="From" htmlFor={fieldId(`turnTimeRules[${index}].minParty`)} className="w-[88px]">
                      <NumberInput
                        id={fieldId(`turnTimeRules[${index}].minParty`)}
                        value={r.minParty}
                        onChange={(v) => update(r.id, { minParty: v })}
                        aria-invalid={rangeError ? true : undefined}
                        aria-describedby={rangeError ? `${fieldId(rangeKey)}-msg` : undefined}
                        className="text-right"
                      />
                    </Field>
                    <Field label="To" htmlFor={fieldId(`turnTimeRules[${index}].maxParty`)} className="w-[88px]">
                      {openEnded ? (
                        <span id={fieldId(`turnTimeRules[${index}].maxParty`)} className="flex min-h-11 items-center text-body text-text-secondary">
                          and up
                        </span>
                      ) : (
                        <NumberInput
                          id={fieldId(`turnTimeRules[${index}].maxParty`)}
                          value={r.maxParty}
                          onChange={(v) => update(r.id, { maxParty: v })}
                          aria-invalid={rangeError ? true : undefined}
                          aria-describedby={rangeError ? `${fieldId(rangeKey)}-msg` : undefined}
                          className="text-right"
                        />
                      )}
                    </Field>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-subhead font-medium text-text-primary" id={`turn-len-${r.id}`}>
                        Keeps the table
                      </span>
                      <Stepper
                        label={`Turn time for ${partiesPhrase(r.minParty, r.maxParty).toLowerCase()}`}
                        value={Number.isFinite(r.minutes) ? r.minutes : 120}
                        min={15}
                        max={600}
                        step={15}
                        formatValue={formatDuration}
                        onChange={(v) => update(r.id, { minutes: v })}
                        className="[&_output]:min-w-[7ch]"
                      />
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      {isLast && (
                        <Switch
                          label="No upper limit"
                          checked={openEnded}
                          onChange={(v) => update(r.id, { maxParty: v ? MAX_PARTY_SIZE : Math.max(r.minParty, largest) })}
                          className="gap-3"
                        />
                      )}
                      <IconButton
                        icon="trash"
                        aria-label={`Remove ${partiesPhrase(r.minParty, r.maxParty).toLowerCase()}`}
                        onClick={() => setDraft((list) => list.filter((x) => x.id !== r.id))}
                        className="text-danger-text"
                      />
                    </div>
                  </div>
                  <p className="tabular text-callout text-text-primary">
                    {partiesPhrase(r.minParty, r.maxParty)} keep the table for {formatDuration(r.minutes || 0)}.
                    <span className="block text-footnote text-text-secondary">
                      A party of {example} at 7:00 PM holds their table until {formatLocalTime(until)}.
                    </span>
                  </p>
                  {(rangeError || minutesError) && (
                    <p id={`${fieldId(rangeKey)}-msg`} data-error-key={shownKeys.join(" ")} tabIndex={-1} className="flex items-start gap-1 text-footnote font-medium text-danger-text">
                      <Icon name="alert" size={14} className="mt-0.5" />
                      {shownMessage}
                    </p>
                  )}
                </li>
              );
            })}
          </Group>
          <GroupError message={listError} errorKey="turnTimeRules" />
          <p className="px-4 text-footnote text-text-secondary">
            Ranges must cover every party from 1 up to {largest} (your largest table or combination) with no gaps. Smart
            seating and online availability use these straight away.
          </p>
        </>
      )}
    </SectionFrame>
  );
}
