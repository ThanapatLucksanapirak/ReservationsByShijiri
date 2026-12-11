"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  GroupedList,
  Icon,
  ListRow,
  Select,
  Sheet,
  Skeleton,
  StatusPill,
  Stepper,
  TextArea,
  useToast,
} from "@/components/ui";
import {
  actions,
  formatMoney,
  formatParty,
  formatTime,
  isApiError,
  usePublicLocations,
  usePublicReservation,
  useClockReady,
  useNow,
} from "@/lib/client";
import { localDateOf, localTimeOf } from "@/lib/domain/time";
import { MAX_NOTE_LENGTH, OCCASIONS } from "@/lib/domain/validation";
import type {
  AvailabilityResult,
  CancellationOutcome,
  Occasion,
  PublicLocation,
  PublicReservation,
} from "@/lib/domain/types";
import { OCCASION_LABELS } from "./details";
import { GroupHeading, TelLink, telHref } from "./parts";
import { AddToCalendar, ReservationCard } from "./ReservationCard";
import { dateTimeLong, freeCancelReminder } from "./text";
import { guestTiming } from "./timing";
import { WhenPicker, type WhenValue } from "./WhenPicker";

type EditField = "occasion" | "dietary" | "notes";


export function ManageReservation({ token }: { token: string }) {
  const { data: r, error, refresh } = usePublicReservation(token);
  const locs = usePublicLocations();
  const location = locs.data?.find((l) => l.id === r?.location.id) ?? null;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const toast = useToast();
  const now = useNow();
  const clockReady = useClockReady();

  const [fewerOpen, setFewerOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [edit, setEdit] = useState<EditField | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<CancellationOutcome | null>(null);

  const stateKey = r ? `${r.status}|${r.startsAt}|${r.partySize}` : error ? `err|${isApiError(error) ? error.code : "x"}` : "";
  useEffect(() => {
    if (!stateKey) return;
    headingRef.current?.focus({ preventScroll: true });
  }, [stateKey]);

  useEffect(() => {
    document.title = r ? `Your reservation ${r.code} · Shijiri` : "Your reservation · Shijiri";
  }, [r]);

  if (!r) {
    if (error && isApiError(error, "NOT_FOUND")) {
      return (
        <div className="flex flex-col gap-6">
          <h1 ref={headingRef} tabIndex={-1} className="text-guest-display font-brand outline-none">
            We couldn&apos;t find that reservation
          </h1>
          <EmptyState
            icon="calendar"
            titleAs="p"
            title="The link may be incomplete or expired."
            body="Please check the link in your confirmation."
            action={
              <Button href="/book" size="lg">
                Make a new reservation
              </Button>
            }
          />
        </div>
      );
    }
    if (error) {
      return (
        <div className="flex flex-col gap-6">
          <h1 ref={headingRef} tabIndex={-1} className="text-guest-display font-brand outline-none">
            Your reservation
          </h1>
          <Banner
            tone="error"
            title="We couldn't reach the restaurant just now."
            action={
              <Button variant="plain" onClick={() => void refresh()}>
                Try again
              </Button>
            }
          >
            {error.message}
          </Banner>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">
          Loading your reservation
        </span>
        <Skeleton width="75%" height={40} />
        <Skeleton width={110} height={24} />
        <Skeleton shape="block" height={240} className="mt-4 rounded-md" />
      </div>
    );
  }

  const tz = r.location.timeZone;
  const when = dateTimeLong(r.startsAt, tz);
  const name = r.guest.firstName;
  const phone = r.location.phone;
  const open = r.status === "booked" || r.status === "confirmed";
  // The demo clock drives late -> passed. The server's canModify (false once the time has
  // started) wins over a client clock that has not caught up yet, or has not synced.
  const local = clockReady ? guestTiming(r, now.getTime()) : { timing: "upcoming" as const, holdUntil: r.holdUntil ?? null };
  const holdUntil = local.holdUntil;
  const timing = open && !r.canModify && local.timing === "upcoming" ? "late" : local.timing;
  const upcoming = open && timing === "upcoming";
  const late = open && timing === "late";
  const passed = open && timing === "passed";
  const insideWindow = r.payment.kind !== "none" && !r.canCancelFree;
  const reminder = freeCancelReminder(r.payment, r.freeCancelUntil, tz, r.canCancelFree, r.createdAt);
  const bookAgain = `/book?loc=${encodeURIComponent(r.location.id)}`;

  let heading: string;
  let body: React.ReactNode = null;
  let actionsNode: React.ReactNode = null;
  if (r.status === "cancelled") {
    heading = "Your reservation is cancelled";
    body = (
      <>
        <p className="tabular">
          {when} · {formatParty(r.partySize)}. {outcome?.message ?? cancelledPaymentLine(r)}
        </p>
        <p className="mt-2">We hope to welcome you another time.</p>
      </>
    );
    actionsNode = (
      <Button href={bookAgain} size="lg" fullWidth>
        Book another time
      </Button>
    );
  } else if (r.status === "arrived" || r.status === "seated") {
    heading = `Enjoy your evening, ${name}`;
    body = <p>You&apos;re with us tonight.</p>;
  } else if (r.status === "finished") {
    heading = `Thank you for joining us, ${name}`;
    body = <p>We hope it was a lovely evening.</p>;
    actionsNode = (
      <Button href={bookAgain} size="lg" fullWidth>
        Book again
      </Button>
    );
  } else if (r.status === "no_show") {
    heading = `We missed you, ${name}`;
    body = (
      <p>
        Your reservation for {when} was marked as missed. If this isn&apos;t right, please call us at{" "}
        <TelLink phone={phone} />.
      </p>
    );
  } else if (late) {
    heading = `Running late, ${name}?`;
    body = holdUntil ? (
      <p>
        We&apos;re holding your table until <span className="tabular">{formatTime(holdUntil, tz)}</span>. Call us at{" "}
        <TelLink phone={phone} /> if you need longer.
      </p>
    ) : (
      <p>
        We&apos;re holding your table. Call us at <TelLink phone={phone} /> if you need longer.
      </p>
    );
    actionsNode = (
      <Button href={telHref(phone)} size="lg" fullWidth leading={<Icon name="phone" size={18} />}>
        <span className="tabular">Call {phone}</span>
      </Button>
    );
  } else if (passed) {
    heading = "This reservation has passed";
    body = (
      <p>
        Your table for {when} is no longer held. If something went wrong, please call us at <TelLink phone={phone} />.
      </p>
    );
    actionsNode = (
      <Button href={bookAgain} size="lg" fullWidth>
        Book again
      </Button>
    );
  } else {
    heading = `Your reservation, ${name}`;
  }

  const canChange = upcoming && r.canModify;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col items-start">
        <h1 ref={headingRef} tabIndex={-1} className="text-guest-display font-brand text-text-primary outline-none">
          {heading}
        </h1>
        <div aria-hidden="true" className="mb-3 mt-4 h-px w-8 bg-brand-accent opacity-60" />
        {late || passed ? null : (
          <span className="inline-flex items-center gap-2">
            <span className="sr-only">Status:</span>
            <StatusPill kind={r.status} size="md" />
          </span>
        )}
        {body ? <div className="mt-3 text-body text-text-secondary">{body}</div> : null}
      </div>

      <ReservationCard r={r} />
      {upcoming && reminder ? (
        <p className="tabular -mt-4 px-4 text-footnote text-text-secondary">{reminder}</p>
      ) : null}

      {canChange ? (
        <>
          <div>
            <GroupHeading>Your requests</GroupHeading>
            <GroupedList aria-label="Your requests">
              <ListRow
                title="Occasion"
                trailing={OCCASION_LABELS[r.occasion]}
                chevron
                onClick={() => setEdit("occasion")}
              />
              <ListRow
                title="Dietary needs & allergies"
                subtitle={r.dietary || "None noted"}
                chevron
                onClick={() => setEdit("dietary")}
              />
              <ListRow title="Notes" subtitle={r.notes || "None"} chevron onClick={() => setEdit("notes")} />
            </GroupedList>
          </div>

          <div className="flex flex-col gap-6">
            {insideWindow ? (
              <div className="flex flex-col gap-2">
                {r.partySize > 1 ? (
                  <GroupedList aria-label="Change party size">
                    <ListRow title="Fewer guests" trailing={formatParty(r.partySize)} chevron onClick={() => setFewerOpen(true)} />
                  </GroupedList>
                ) : null}
                <p className="px-4 text-footnote text-text-secondary">
                  You can still update your requests and remove guests here. To move the time or add guests within{" "}
                  {r.payment.cancelWindowHours} hours, please call us at <TelLink phone={phone} />.
                </p>
              </div>
            ) : (
              <GroupedList aria-label="Change reservation">
                <ListRow title="Change date, time or party size" chevron onClick={() => setChangeOpen(true)} />
              </GroupedList>
            )}
            <GroupedList aria-label="Cancel reservation">
              <ListRow
                title="Cancel reservation"
                destructive
                onClick={() => {
                  setCancelError(null);
                  setCancelOpen(true);
                }}
              />
            </GroupedList>
          </div>
        </>
      ) : null}

      {upcoming || actionsNode ? (
        <div className="flex flex-col gap-3">
          {upcoming ? <AddToCalendar r={r} variant="tinted" /> : null}
          {actionsNode}
        </div>
      ) : null}

      <p className="text-footnote text-text-secondary">
        Questions? Call us at <TelLink phone={phone} />.
      </p>

      {canChange && location ? (
        <ChangeSheet
          open={changeOpen}
          onClose={() => setChangeOpen(false)}
          r={r}
          location={location}
          onSaved={(updated) => {
            setChangeOpen(false);
            toast.success(`Your reservation is now ${dateTimeLong(updated.startsAt, tz)}.`);
          }}
        />
      ) : null}

      {canChange && insideWindow ? (
        <FewerGuestsSheet
          open={fewerOpen}
          r={r}
          onClose={() => setFewerOpen(false)}
          onSaved={(n) => {
            setFewerOpen(false);
            toast.success(`Your table is now for ${formatParty(n)}.`);
          }}
        />
      ) : null}

      {canChange ? (
        <EditSheet
          field={edit}
          r={r}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            toast.success("Your changes are saved.");
          }}
        />
      ) : null}

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel your reservation?"
        destructive
        loading={cancelling}
        cancelLabel="Keep reservation"
        confirmLabel={
          insideWindow
            ? r.payment.kind === "deposit"
              ? "Cancel and forfeit the deposit"
              : "Cancel and accept the fee"
            : "Cancel reservation"
        }
        onConfirm={async () => {
          if (cancelling) return;
          setCancelling(true);
          setCancelError(null);
          try {
            const res = await actions.booking.cancel(token);
            setOutcome(res.outcome);
            setCancelOpen(false);
            toast.success("Your reservation is cancelled.", res.outcome.message);
          } catch (e) {
            if (isApiError(e, "INVALID_TRANSITION")) {
              // The server refuses a guest cancel once the time has started (glitches-04).
              setCancelError(
                `Your reservation has already started, so it can't be cancelled online. Please call us at ${phone}.`,
              );
              void refresh();
            } else {
              setCancelError(isApiError(e) ? e.message : "Something went wrong. Please try again.");
            }
          } finally {
            setCancelling(false);
          }
        }}
      >
        <CancelBody r={r} insideWindow={insideWindow} when={when} error={cancelError} />
      </ConfirmDialog>
    </div>
  );
}

function cancelledPaymentLine(r: PublicReservation): string {
  if (r.payment.status === "refunded") return "Your deposit has been refunded.";
  if (r.payment.feePending || r.payment.status === "fee_charged" || r.payment.status === "forfeited") {
    return r.payment.kind === "deposit"
      ? "Your deposit was kept under the policy you agreed to."
      : "A late-cancellation fee may apply, as agreed.";
  }
  return "No fee was charged.";
}

function CancelBody({
  r,
  insideWindow,
  when,
  error,
}: {
  r: PublicReservation;
  insideWindow: boolean;
  when: string;
  error: string | null;
}) {
  const p = r.payment;
  const total = formatMoney(p.amountCents);
  const hours = `${p.cancelWindowHours} hours`;
  return (
    <div className="flex flex-col gap-3 text-body text-text-primary">
      <p className="tabular">
        {when} · {formatParty(r.partySize)}.{" "}
        {!insideWindow ? (p.kind === "deposit" ? `Your ${total} deposit will be refunded in full.` : "There's no charge to cancel.") : null}
      </p>
      {insideWindow ? (
        <>
          <Banner tone="warning">
            {p.kind === "deposit"
              ? `It's less than ${hours} before your reservation, so your ${total} deposit won't be refunded.`
              : `It's less than ${hours} before your reservation, so a late-cancellation fee of ${total} (${formatMoney(
                  p.amountPerGuestCents,
                )} per guest) applies under the policy you agreed to.`}
          </Banner>
          <p className="text-footnote text-text-secondary">
            If something has come up, please call us at <span className="tabular">{r.location.phone}</span>.
            We&apos;ll do what we can.
          </p>
        </>
      ) : null}
      {error ? <Banner tone="error">{error}</Banner> : null}
    </div>
  );
}

function ChangeSheet({
  open,
  onClose,
  r,
  location,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  r: PublicReservation;
  location: PublicLocation;
  onSaved: (r: PublicReservation) => void;
}) {
  const tz = r.location.timeZone;
  const initial: WhenValue = {
    party: r.partySize,
    date: localDateOf(r.startsAt, tz),
    time: localTimeOf(r.startsAt, tz),
  };
  const [value, setValue] = useState<WhenValue>(initial);
  const [avail, setAvail] = useState<AvailabilityResult | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [needTime, setNeedTime] = useState(false);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValue({ party: r.partySize, date: localDateOf(r.startsAt, tz), time: localTimeOf(r.startsAt, tz) });
      setMessage(null);
      setNeedTime(false);
    }
  }, [open, r.partySize, r.startsAt, tz]);

  const onChange = useCallback((patch: Partial<WhenValue>) => setValue((v) => ({ ...v, ...patch })), []);
  const onAvailability = useCallback((a: AvailabilityResult | undefined) => setAvail(a), []);

  const slot = avail?.slots.find((s) => s.localTime === value.time && s.available) ?? null;
  const newKind = avail?.paymentRule?.kind ?? "none";
  const ruleChanges = !!avail && !avail.callUs && newKind !== r.payment.kind;
  const unchanged = slot?.startsAt === r.startsAt && value.party === r.partySize;

  async function save() {
    if (saving) return;
    setMessage(null);
    if (!slot) {
      setNeedTime(true);
      return;
    }
    if (ruleChanges) return;
    if (unchanged) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const updated = await actions.booking.modify(r.manageToken, { startsAt: slot.startsAt, partySize: value.party });
      onSaved(updated);
    } catch (e) {
      if (isApiError(e, "SLOT_TAKEN")) {
        setMessage("That time was just taken. Please choose another.");
        setValue((v) => ({ ...v, time: null }));
      } else {
        setMessage(isApiError(e) ? e.message : "Something went wrong. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Change reservation"
      size="md"
      footer={
        <div className="flex flex-col gap-2">
          {needTime && !slot ? (
            <p role="alert" className="text-footnote font-medium text-danger-text">
              Choose a time to continue.
            </p>
          ) : null}
          <Button size="lg" fullWidth loading={saving} onClick={() => void save()} disabled={ruleChanges}>
            {saving ? "Updating…" : "Update reservation"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 px-5 pb-4">
        {message ? <Banner tone="warning">{message}</Banner> : null}
        {ruleChanges ? (
          <Banner tone="info">
            {newKind === "deposit"
              ? `For ${value.party} or more guests, a deposit applies.`
              : "This party size has a different payment policy."}{" "}
            Please call us at <span className="tabular">{location.phone}</span> to change your party size.
          </Banner>
        ) : null}
        <WhenPicker
          location={location}
          value={value}
          onChange={onChange}
          token={r.manageToken}
          currentStartsAt={r.startsAt}
          onAvailability={onAvailability}
          idPrefix="change"
        />
      </div>
    </Sheet>
  );
}

/** G1: inside the cancellation window a guest can still drop guests online. */
function FewerGuestsSheet({
  open,
  r,
  onClose,
  onSaved,
}: {
  open: boolean;
  r: PublicReservation;
  onClose: () => void;
  onSaved: (partySize: number) => void;
}) {
  const [party, setParty] = useState(r.partySize);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setParty(r.partySize);
      setMessage(null);
    }
  }, [open, r.partySize]);

  async function save() {
    if (saving) return;
    if (party === r.partySize) {
      onClose();
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await actions.booking.modify(r.manageToken, { partySize: party });
      onSaved(party);
    } catch (e) {
      setMessage(isApiError(e) ? e.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Fewer guests"
      size="sm"
      footer={
        <Button size="lg" fullWidth loading={saving} onClick={() => void save()}>
          {saving ? "Updating…" : "Update party size"}
        </Button>
      }
    >
      <div className="flex flex-col gap-4 px-5 pb-4">
        {message ? <Banner tone="warning">{message}</Banner> : null}
        <div className="flex items-center justify-between gap-4">
          <span className="text-body text-text-primary">Guests</span>
          <Stepper value={party} onChange={setParty} min={1} max={r.partySize} label="Guests" formatValue={formatParty} />
        </div>
      </div>
    </Sheet>
  );
}

function EditSheet({
  field,
  r,
  onClose,
  onSaved,
}: {
  field: EditField | null;
  r: PublicReservation;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [occasion, setOccasion] = useState<Occasion>(r.occasion);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!field) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOccasion(r.occasion);
    setText(field === "dietary" ? r.dietary : field === "notes" ? r.notes : "");
    setError(null);
  }, [field, r.occasion, r.dietary, r.notes]);

  const title = field === "occasion" ? "Occasion" : field === "dietary" ? "Dietary needs & allergies" : "Notes";

  async function save() {
    if (!field || saving) return;
    if (field !== "occasion" && text.length > MAX_NOTE_LENGTH) {
      setError(`Please keep this under ${MAX_NOTE_LENGTH} characters.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await actions.booking.modify(
        r.manageToken,
        field === "occasion" ? { occasion } : field === "dietary" ? { dietary: text.trim() } : { notes: text.trim() },
      );
      onSaved();
    } catch (e) {
      setError(isApiError(e) ? (Object.values(e.fields)[0] ?? e.message) : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={field !== null}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <Button size="lg" fullWidth loading={saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      }
    >
      <div className="px-5 pb-4">
        {field === "occasion" ? (
          <Select
            label="Occasion"
            data-autofocus
            value={occasion}
            onChange={(e) => setOccasion(e.target.value as Occasion)}
            options={OCCASIONS.map((o) => ({ value: o, label: OCCASION_LABELS[o] }))}
            error={error ?? undefined}
          />
        ) : (
          <TextArea
            label={title}
            data-autofocus
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            hint={
              field === "dietary"
                ? "Our kitchen will prepare around these. Tell us if anyone has a severe allergy."
                : "Accessibility needs, seating requests or a surprise we can help with."
            }
            error={error ?? undefined}
          />
        )}
      </div>
    </Sheet>
  );
}
