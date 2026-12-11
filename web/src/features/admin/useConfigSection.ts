"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui";
import { actions, isApiError, useStaffSnapshot } from "@/lib/client";
import { hasErrors, validateConfig } from "@/lib/domain/validation";
import type {
  BookingRules,
  FieldErrors,
  ID,
  ISODateTime,
  LocationConfig,
  PaymentRule,
  ServicePeriod,
  StaffSnapshot,
  TurnTimeRule,
} from "@/lib/domain/types";
import {
  SECTION_ERROR_PREFIXES,
  errorsFor,
  mergeSection,
  toConfigBody,
  type ConfigSection,
  type FloorDraft,
} from "./model";
import { useSectionDraft } from "./useSectionDraft";
import { useUnsavedGuard, type UnsavedGuard } from "./useUnsavedGuard";

export interface DraftByKind {
  hours: ServicePeriod[];
  floor: FloorDraft;
  "turn-times": TurnTimeRule[];
  booking: BookingRules;
  payments: PaymentRule[];
}

export interface BlockedItem {
  type: "table" | "combination";
  id: ID;
  name: string;
  reason: string;
  reservations: { id: ID; code: string; startsAt: ISODateTime }[];
}

export interface SaveState {
  dirty: boolean;
  changeCount: number;
  saving: boolean;
  /** Errors to show next to fields (client validation + last server answer). */
  errors: FieldErrors;
  /** Save was pressed while errors exist: show the summary. */
  attempted: boolean;
  /** "Saved" flash for ~2 s after a save. */
  justSaved: boolean;
  stale: boolean;
  guard: UnsavedGuard;
  save: () => Promise<boolean>;
  discard: () => void;
}

export interface ConfigSectionApi<K extends keyof DraftByKind> extends SaveState {
  snapshot: StaffSnapshot | undefined;
  config: LocationConfig | undefined;
  loadError: string | null;
  draft: DraftByKind[K] | undefined;
  base: DraftByKind[K] | undefined;
  setDraft: (update: (draft: DraftByKind[K]) => DraftByKind[K]) => void;
  conflict: BlockedItem[] | null;
  clearConflict: () => void;
}

const SAVED_COPY = "Saved. New bookings use these settings.";
const SAVED_DETAIL = "Existing reservations keep their times.";

/** Focus the first invalid control inside the section. */
export function focusFirstError() {
  requestAnimationFrame(() => {
    // A control marked invalid, else a group message (e.g. "Add at least one turn time."), else the summary.
    const el =
      document.querySelector<HTMLElement>('[data-admin-section] [aria-invalid="true"]') ??
      document.querySelector<HTMLElement>("[data-admin-section] [data-error-key]:not([data-error-key=''])") ??
      document.querySelector<HTMLElement>("[data-admin-section] [data-error-summary] button");
    el?.focus();
    el?.scrollIntoView({ block: "center", behavior: "auto" });
  });
}

/** Shared "Saved" flash timer. */
export function useSavedFlash(): [boolean, () => void] {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!at) return;
    const t = window.setTimeout(() => setAt(0), 2000);
    return () => window.clearTimeout(t);
  }, [at]);
  return [at !== 0, () => setAt(Date.now())];
}

/**
 * One config section of one location: local draft, validation, save, unsaved
 * guard. Save sends ONLY this section's key(s) with complete lists.
 */
export function useConfigSection<K extends keyof DraftByKind>(
  locationId: ID,
  kind: K,
  select: (cfg: LocationConfig) => DraftByKind[K],
  opts: {
    ordered?: boolean;
    /** Section-specific checks, merged over validateConfig's messages (same key wins). */
    extraErrors?: (draft: DraftByKind[K], cfg: LocationConfig) => FieldErrors;
    /**
     * Final pass over the client errors, e.g. to drop a generic list message
     * when a more specific row message already describes the same problem
     * (each problem is shown once).
     */
    refineErrors?: (errors: FieldErrors, draft: DraftByKind[K], cfg: LocationConfig) => FieldErrors;
  } = {},
): ConfigSectionApi<K> {
  const toast = useToast();
  const snap = useStaffSnapshot(locationId);
  const config = snap.data?.config;
  const server = useMemo(() => (config ? select(config) : undefined), [config, select]);
  const d = useSectionDraft<DraftByKind[K]>(server, { ordered: opts.ordered });
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [conflict, setConflict] = useState<BlockedItem[] | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, flashSaved] = useSavedFlash();
  const guard = useUnsavedGuard(d.dirty);
  const { extraErrors, refineErrors } = opts;

  const clientErrors = useMemo<FieldErrors>(() => {
    if (!config || d.draft === undefined || !d.dirty) return {};
    const section = { kind, draft: d.draft } as ConfigSection;
    const merged = mergeSection(config, section);
    const all: FieldErrors = {
      ...errorsFor(validateConfig(merged), SECTION_ERROR_PREFIXES[kind]),
      ...(extraErrors ? extraErrors(d.draft, config) : {}),
    };
    return refineErrors ? refineErrors(all, d.draft, config) : all;
  }, [config, d.draft, d.dirty, kind, extraErrors, refineErrors]);

  const errors = useMemo(() => ({ ...clientErrors, ...serverErrors }), [clientErrors, serverErrors]);

  const { setDraft: rawSetDraft, commit, discard: rawDiscard } = d;
  const setDraft = useCallback(
    (update: (draft: DraftByKind[K]) => DraftByKind[K]) => {
      setServerErrors((e) => (Object.keys(e).length ? {} : e));
      rawSetDraft(update);
    },
    [rawSetDraft],
  );

  const discard = useCallback(() => {
    rawDiscard();
    setServerErrors({});
    setConflict(null);
    setAttempted(false);
  }, [rawDiscard]);

  const save = useCallback(async (): Promise<boolean> => {
    if (d.draft === undefined || !config) return false;
    if (hasErrors(clientErrors)) {
      setAttempted(true);
      focusFirstError();
      return false;
    }
    setSaving(true);
    try {
      const section = { kind, draft: d.draft, base: d.base } as ConfigSection;
      const saved = await actions.admin.saveConfig(locationId, toConfigBody(section));
      commit(select(saved));
      setServerErrors({});
      setConflict(null);
      setAttempted(false);
      flashSaved();
      toast.success(SAVED_COPY, SAVED_DETAIL);
      return true;
    } catch (e) {
      if (isApiError(e, "VALIDATION")) {
        setServerErrors(e.fields);
        setAttempted(true);
        focusFirstError();
      } else if (isApiError(e, "CONFLICT")) {
        const blocked = (e.details as { blocked?: BlockedItem[] } | undefined)?.blocked ?? [];
        setConflict(blocked);
        toast.error("Not saved", e.message);
      } else {
        toast.error("Couldn't save", isApiError(e) ? e.message : "Something went wrong. Try again.");
      }
      return false;
    } finally {
      setSaving(false);
    }
    // flashSaved / toast are stable enough for this handler
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.draft, d.base, config, clientErrors, kind, locationId, commit, select]);

  return {
    snapshot: snap.data,
    config,
    loadError: snap.error ? snap.error.message : null,
    draft: d.draft,
    base: d.base,
    setDraft,
    dirty: d.dirty,
    changeCount: d.changeCount,
    stale: d.stale,
    saving,
    errors,
    attempted,
    justSaved,
    guard,
    save,
    discard,
    conflict,
    clearConflict: () => setConflict(null),
  };
}

export { hasErrors };
