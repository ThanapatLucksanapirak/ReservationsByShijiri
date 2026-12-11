"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button, Checkbox, Stepper, TextArea, TextField, useToast } from "@/components/ui";
import { actions, formatTime, isApiError, useWaitQuote } from "@/lib/client";
import { MAX_NOTE_LENGTH } from "@/lib/domain/validation";
import type { WaitlistEntry } from "@/lib/domain/types";
import { cn } from "@/lib/ui";
import { showMockHint } from "./mockHint";
import { STAFF_CAPPED_TEXT, adjustedQuote, formatQuote, quoteRangeText } from "./model";

export const MAX_WAITLIST_PARTY = 12;
const LONG_WAIT_MIN = 90;

export interface WaitlistFormProps {
  locationId: string;
  timeZone: string;
  /** add: a new party (live quote); edit: change a stored entry. */
  mode: "add" | "edit";
  entry?: WaitlistEntry;
  /** Walk-in sheet: party size already chosen above; hides the stepper. */
  fixedPartySize?: number;
  initialPartySize?: number;
  autoFocusName?: boolean;
  /** Extra button rendered next to submit (e.g. "Seat at T7 anyway"). */
  secondary?: ReactNode;
  onDone: (entry: WaitlistEntry) => void;
  onCancel?: () => void;
}

/** Add-to-waitlist / edit form: name, party, phone, SMS consent, notes and the quoted range. */
export function WaitlistForm({
  locationId,
  timeZone,
  mode,
  entry,
  fixedPartySize,
  initialPartySize = 2,
  autoFocusName,
  secondary,
  onDone,
  onCancel,
}: WaitlistFormProps) {
  const toast = useToast();
  const [name, setName] = useState(entry?.name ?? "");
  const [party, setParty] = useState(entry?.partySize ?? initialPartySize);
  const partySize = fixedPartySize ?? party;
  const [phone, setPhone] = useState(entry?.phone ?? "");
  const [consent, setConsent] = useState(entry?.smsConsent ?? false);
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [offset, setOffset] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const quoteLabelId = useId();

  const live = useWaitQuote(mode === "add" ? locationId : null, mode === "add" ? partySize : null);
  const base =
    mode === "edit" && entry
      ? { low: entry.quotedMinLow, high: entry.quotedMinHigh }
      : live.data
        ? { low: live.data.minLow, high: live.data.minHigh }
        : null;
  const quote = base ? adjustedQuote(base.low, base.high, offset) : null;
  // `capped` is optional on the server quote (platform batch); the formatter also caps past 2 h.
  const liveCapped = mode === "add" && offset === 0 && !!(live.data as { capped?: boolean } | undefined)?.capped;
  const quoteView = quote ? formatQuote(quote.low, quote.high, { capped: liveCapped }) : null;
  const hasPhone = phone.trim().length > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Enter a name.";
    setErrors(errs);
    if (errs.name) {
      document.getElementById(`${quoteLabelId}-name`)?.focus();
      return;
    }
    setBusy(true);
    try {
      let saved: WaitlistEntry;
      if (mode === "add") {
        saved = await actions.waitlist.add({
          locationId,
          name: name.trim(),
          phone: hasPhone ? phone.trim() : null,
          partySize,
          notes: notes.trim(),
          smsConsent: consent && hasPhone,
          ...(quote ? { quotedMinLow: quote.low, quotedMinHigh: quote.high } : {}),
        });
        toast.success(`${saved.name} is on the list`, `Quoted ${quoteRangeText(saved.quotedMinLow, saved.quotedMinHigh)}.`);
        showMockHint(
          saved.phone
            ? `Mock text to ${saved.name} with their live waitlist link.`
            : `${saved.name} has no phone: share the guest view link from their row.`,
        );
      } else {
        if (!entry) return;
        saved = await actions.waitlist.update(entry.id, {
          name: name.trim(),
          phone: hasPhone ? phone.trim() : null,
          partySize,
          notes: notes.trim(),
          smsConsent: consent && hasPhone,
          ...(offset !== 0 && quote ? { quotedMinLow: quote.low, quotedMinHigh: quote.high } : {}),
        });
        toast.success(`${saved.name} updated`);
      }
      onDone(saved);
    } catch (err) {
      if (isApiError(err, "VALIDATION")) {
        setErrors(err.fields);
        toast.error("Check the highlighted fields.");
      } else if (isApiError(err)) {
        toast.error(mode === "add" ? "Not added" : "Not saved", err.message);
      } else {
        toast.error("That change didn't save. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  let quoteMain: string;
  let quoteSub: string;
  if (mode === "edit") {
    quoteMain = quoteView?.text ?? "";
    quoteSub = quoteView?.capped
      ? STAFF_CAPPED_TEXT
      : offset === 0
        ? "Quoted when they joined"
        : "New quote (the guest page shows this range)";
  } else if (!live.data) {
    quoteMain = live.error ? "No estimate" : "Estimating…";
    quoteSub = live.error ? "Set the quote yourself." : "";
  } else if (live.data.noFit) {
    quoteMain = "No estimate";
    quoteSub = `No table or combination seats ${partySize}. Check with the manager.`;
  } else {
    quoteMain = quoteView?.text ?? "";
    const ahead = live.data.partiesAhead;
    const aheadText = ahead === 0 ? "No parties ahead" : `${ahead} ${ahead === 1 ? "party" : "parties"} ahead`;
    quoteSub = quoteView?.capped
      ? `${aheadText}. ${STAFF_CAPPED_TEXT}`
      : `${aheadText} · ${offset === 0 ? "live estimate" : `adjusted ${offset > 0 ? "+" : "−"}${Math.abs(offset)} min`}`;
  }
  const longWait =
    mode === "add" && live.data && !live.data.noFit && live.data.minHigh > LONG_WAIT_MIN && !quoteView?.capped && live.data.estimatedSeatAt
      ? `Long wait: the next table for ${partySize} frees around ${formatTime(live.data.estimatedSeatAt, timeZone)}.`
      : null;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        id={`${quoteLabelId}-name`}
        label="Name"
        required
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          if (errors.name) setErrors((x) => ({ ...x, name: "" }));
        }}
        error={errors.name || undefined}
        autoComplete="off"
        maxLength={60}
        data-autofocus={autoFocusName ? true : undefined}
      />
      {fixedPartySize === undefined && (
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-body text-text-primary" id={`${quoteLabelId}-party`}>
            Party size
          </span>
          <Stepper
            label="Party size"
            value={party}
            min={1}
            max={MAX_WAITLIST_PARTY}
            onChange={(n) => {
              setParty(n);
              setOffset(0);
            }}
            formatValue={(n) => `${n}`}
          />
        </div>
      )}
      {errors.partySize && <p className="text-footnote text-danger-text">{errors.partySize}</p>}
      <TextField
        label="Phone"
        optional
        type="tel"
        inputMode="tel"
        autoComplete="off"
        value={phone}
        onChange={(e) => {
          setPhone(e.target.value);
          if (!e.target.value.trim()) setConsent(false);
          if (errors.phone) setErrors((x) => ({ ...x, phone: "" }));
        }}
        error={errors.phone || undefined}
        placeholder="(212) 555-0142"
      />
      <Checkbox
        label="Text me when the table is ready"
        description={hasPhone ? "Ask the guest first. Mock text only." : "Add a phone number to text them."}
        checked={consent && hasPhone}
        disabled={!hasPhone}
        onChange={(e) => setConsent(e.target.checked)}
      />
      <TextArea
        label="Notes"
        optional
        rows={2}
        value={notes}
        maxLength={MAX_NOTE_LENGTH}
        onChange={(e) => setNotes(e.target.value)}
        error={errors.notes || undefined}
        placeholder="High chair, patio, celebration"
      />

      <div
        role="group"
        aria-labelledby={`${quoteLabelId}-q`}
        className="flex items-center gap-3 rounded-[12px] bg-fill px-4 py-3"
      >
        <div className="min-w-0 flex-1">
          <p id={`${quoteLabelId}-q`} className="text-footnote text-text-secondary">
            Quote to tell the guest
          </p>
          <p className="tabular text-title-3 font-semibold" aria-live="polite">
            {quoteMain}
          </p>
          {quoteSub && <p className="tabular text-footnote text-text-secondary">{quoteSub}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            variant="gray"
            size="sm"
            aria-label="Quote 5 minutes shorter"
            disabled={!quote || (quote.low === 0 && quote.high === 0) || (liveCapped && offset === 0)}
            onClick={() => setOffset((o) => (quote && quote.high > 0 ? o - 5 : o))}
          >
            <span className="tabular">−5</span>
          </Button>
          <Button
            variant="gray"
            size="sm"
            aria-label="Quote 5 minutes longer"
            disabled={!quote || !!quoteView?.capped}
            onClick={() => setOffset((o) => o + 5)}
          >
            <span className="tabular">+5</span>
          </Button>
        </div>
      </div>
      {longWait && <p className="-mt-2 px-1 text-footnote text-text-secondary">{longWait}</p>}

      <div className={cn("flex flex-col gap-2", onCancel && "sm:flex-row-reverse")}>
        <Button type="submit" size="lg" fullWidth loading={busy}>
          {mode === "add" ? "Add to waitlist" : "Save changes"}
        </Button>
        {secondary}
        {onCancel && (
          <Button variant="plain" size="lg" fullWidth onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** "About 45–60 min · 2 parties ahead" for a NEW party (live estimate), shown under "No table for 4". */
export function LiveQuoteLine({ locationId, partySize }: { locationId: string; partySize: number }) {
  const q = useWaitQuote(locationId, partySize);
  if (!q.data) return null;
  if (q.data.noFit) {
    return <p className="text-subhead text-text-secondary">No table or combination seats {partySize}.</p>;
  }
  const ahead = q.data.partiesAhead;
  const aheadText = ahead === 0 ? "no parties ahead" : `${ahead} ${ahead === 1 ? "party" : "parties"} ahead`;
  const view = formatQuote(q.data.minLow, q.data.minHigh, { capped: !!(q.data as { capped?: boolean }).capped });
  if (view.capped) {
    return (
      <p className="tabular text-subhead text-text-secondary">
        {STAFF_CAPPED_TEXT} <span className="whitespace-nowrap">({aheadText})</span>
      </p>
    );
  }
  return (
    <p className="tabular text-subhead text-text-secondary">
      {q.data.minHigh <= 0 ? "A table should free up any moment" : view.text.startsWith("About ") ? view.text : `About ${view.text}`}
      {" · "}
      {aheadText}
    </p>
  );
}
