"use client";

import { useCallback, useMemo, useState } from "react";
import { Banner, Field, Select, Switch, TextArea, TextField, useToast } from "@/components/ui";
import { actions, isApiError, useClockReady, useNow, useStaffSnapshot } from "@/lib/client";
import { formatDate, formatTime } from "@/lib/domain/time";
import type { FieldErrors, ID, LocationPatch } from "@/lib/domain/types";
import { validateName } from "@/lib/domain/validation";
import { isValidTimeZone } from "@/lib/domain/time";
import { fieldId, selectDetails, supportedTimeZones, timeZoneLabel, timeZoneOptions, type DetailsDraft } from "../model";
import { SectionFrame } from "../parts";
import { focusFirstError, useSavedFlash, type SaveState } from "../useConfigSection";
import { useSectionDraft } from "../useSectionDraft";
import { useUnsavedGuard } from "../useUnsavedGuard";

function validateDetails(d: DetailsDraft): FieldErrors {
  const e: FieldErrors = {};
  const n = validateName(d.name, "location name");
  if (n) e.name = n;
  if (!isValidTimeZone(d.timeZone)) e.timeZone = "Choose a valid time zone.";
  for (const key of ["address", "phone", "blurb"] as const) {
    if (d[key].length > 300) e[key] = "Keep this under 300 characters.";
  }
  return e;
}

export function DetailsSection({ locationId, welcome = false }: { locationId: ID; welcome?: boolean }) {
  const toast = useToast();
  const snap = useStaffSnapshot(locationId);
  const location = snap.data?.config.location;
  const server = useMemo(() => (location ? selectDetails(location) : undefined), [location]);
  const d = useSectionDraft(server);
  const guard = useUnsavedGuard(d.dirty);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, flashSaved] = useSavedFlash();
  const [showTip, setShowTip] = useState(welcome);
  const [tzFilter, setTzFilter] = useState("");
  const allZones = useMemo(() => supportedTimeZones(), []);
  const now = useNow();
  const clockReady = useClockReady();

  const clientErrors = useMemo(() => (d.draft && d.dirty ? validateDetails(d.draft) : {}), [d.draft, d.dirty]);
  const errors = { ...clientErrors, ...serverErrors };
  const { setDraft: rawSet, commit, discard: rawDiscard } = d;
  const set = useCallback(
    <K extends keyof DetailsDraft>(key: K, value: DetailsDraft[K]) => {
      setServerErrors({});
      rawSet((draft) => ({ ...draft, [key]: value }));
    },
    [rawSet],
  );

  const save = useCallback(async () => {
    if (!d.draft || !d.base) return false;
    if (Object.keys(clientErrors).length) {
      setAttempted(true);
      focusFirstError();
      return false;
    }
    const patch: LocationPatch = {};
    for (const key of Object.keys(d.draft) as (keyof DetailsDraft)[]) {
      if (d.draft[key] !== d.base[key]) (patch as Record<string, unknown>)[key] = d.draft[key];
    }
    setSaving(true);
    try {
      const saved = await actions.admin.updateLocation(locationId, patch);
      commit(selectDetails(saved));
      setServerErrors({});
      setAttempted(false);
      flashSaved();
      toast.success("Saved. New bookings use these settings.");
      return true;
    } catch (e) {
      if (isApiError(e, "VALIDATION")) {
        setServerErrors(e.fields);
        setAttempted(true);
        focusFirstError();
      } else {
        toast.error("Couldn't save", isApiError(e) ? e.message : "Something went wrong. Try again.");
      }
      return false;
    } finally {
      setSaving(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.draft, d.base, clientErrors, locationId, commit]);

  const state: SaveState = {
    dirty: d.dirty,
    changeCount: d.changeCount,
    saving,
    errors,
    attempted,
    justSaved,
    stale: d.stale,
    guard,
    save,
    discard: () => {
      rawDiscard();
      setServerErrors({});
      setAttempted(false);
    },
  };

  const draft = d.draft;
  const zones = draft ? timeZoneOptions(allZones, tzFilter, draft.timeZone) : { common: [], other: [] };

  return (
    <SectionFrame locationId={locationId} slug="details" state={state} loading={!draft} loadError={snap.error?.message}>
      {draft && location && (
        <>
          {showTip && (
            <Banner tone="success" title="Location added" onDismiss={() => setShowTip(false)}>
              We&apos;ve set up sensible defaults. Check the floor and hours before taking bookings.
            </Banner>
          )}
          <section aria-labelledby="details-about" className="flex flex-col gap-2">
            <h2 id="details-about" className="px-4 text-footnote font-semibold text-text-secondary">
              About this location
            </h2>
            <div className="flex flex-col gap-4 rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)] md:p-5">
              <TextField
                id={fieldId("name")}
                label="Name"
                required
                value={draft.name}
                onChange={(e) => set("name", e.target.value)}
                error={errors.name}
                autoComplete="organization"
              />
              <TextField
                id={fieldId("address")}
                label="Address"
                value={draft.address}
                onChange={(e) => set("address", e.target.value)}
                error={errors.address}
                autoComplete="street-address"
              />
              <TextField
                id={fieldId("phone")}
                label="Phone"
                type="tel"
                value={draft.phone}
                onChange={(e) => set("phone", e.target.value)}
                error={errors.phone}
                hint="Guests see this when a party is too large to book online."
                autoComplete="tel"
              />
              <TextArea
                id={fieldId("blurb")}
                label="Short description"
                optional
                rows={2}
                value={draft.blurb}
                onChange={(e) => set("blurb", e.target.value)}
                error={errors.blurb}
                hint="One line on the guest booking page."
              />
            </div>
          </section>

          <section aria-labelledby="details-tz" className="flex flex-col gap-2">
            <h2 id="details-tz" className="px-4 text-footnote font-semibold text-text-secondary">
              Time zone
            </h2>
            <div className="flex flex-col gap-4 rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)] md:p-5">
              <TextField
                label="Find a time zone"
                type="search"
                value={tzFilter}
                onChange={(e) => setTzFilter(e.target.value)}
                placeholder="City or region, for example Chicago"
                hint={`${zones.common.length + zones.other.length} matching`}
              />
              <Field
                label="Time zone"
                htmlFor={fieldId("timeZone")}
                error={errors.timeZone}
                hint={
                  clockReady ? (
                    <span className="tabular">
                      Local time there: {formatTime(now.getTime(), draft.timeZone)}, {formatDate(now.getTime(), draft.timeZone)} (demo clock)
                    </span>
                  ) : undefined
                }
              >
                <Select id={fieldId("timeZone")} value={draft.timeZone} onChange={(e) => set("timeZone", e.target.value)}>
                  {zones.common.length > 0 && (
                    <optgroup label="United States">
                      {zones.common.map((z) => (
                        <option key={z} value={z}>
                          {timeZoneLabel(z)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {zones.other.length > 0 && (
                    <optgroup label="All time zones">
                      {zones.other.map((z) => (
                        <option key={z} value={z}>
                          {timeZoneLabel(z)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </Select>
              </Field>
            </div>
            <p className="px-4 text-footnote text-text-secondary">
              Every time a guest or host sees for this location is shown in this zone.
            </p>
          </section>

          <section aria-labelledby="details-status" className="flex flex-col gap-2">
            <h2 id="details-status" className="px-4 text-footnote font-semibold text-text-secondary">
              Status
            </h2>
            <div className="flex flex-col rounded-md bg-[var(--group-bg)] px-4 py-1 shadow-[var(--group-shadow)]">
              <Switch
                id={fieldId("active")}
                label="Active"
                description="Inactive locations don't show to guests and can't take bookings."
                checked={draft.active}
                onChange={(v) => set("active", v)}
                aria-invalid={errors.active ? true : undefined}
              />
              {errors.active && <p className="pb-2 text-footnote font-medium text-danger-text">{errors.active}</p>}
            </div>
          </section>

          <section aria-labelledby="details-square" className="flex flex-col gap-2">
            <h2 id="details-square" className="px-4 text-footnote font-semibold text-text-secondary">
              Payments provider
            </h2>
            <div className="rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)] md:p-5">
              <TextField
                label="Square location"
                value={location.squareLocationId ?? "Not connected"}
                disabled
                readOnly
                hint="MOCK - connected in a later phase. No real card is ever charged in this demo."
              />
            </div>
          </section>
        </>
      )}
    </SectionFrame>
  );
}
