"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Banner, Button, Card, Checkbox, GroupedList, Icon, ListRow, MockBadge, Skeleton } from "@/components/ui";
import {
  actions,
  formatLocalDate,
  formatParty,
  isApiError,
  newIdempotencyKey,
  useAvailability,
  useClockReady,
  useNow,
} from "@/lib/client";
import { POLICY_CHECKBOX_LABEL, TEST_CARD_LABEL } from "@/lib/domain/payment";
import type { LocalDate, PublicLocation, SlotOption, SlotTakenDetails } from "@/lib/domain/types";
import { mapServerFields, OCCASION_LABELS, serializeDietary, serializeNotes, type DetailsErrors, type DetailsForm } from "./details";
import { ActionBar, GroupHeading, LiveRegion, StepHeader } from "./parts";
import { SlotTakenSheet } from "./SlotTakenSheet";
import { dayLong, formatTurn, policyCopy } from "./text";
import type { WhenValue } from "./WhenPicker";

export function ReserveStep({
  headingRef,
  stepLabel,
  back,
  location,
  when,
  details,
  onEdit,
  onPickSlot,
  onDetailErrors,
  onDone,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  stepLabel: string | null;
  back: { label: string; onClick: () => void };
  location: PublicLocation;
  when: WhenValue;
  details: DetailsForm;
  onEdit: (step: "when" | "details") => void;
  onPickSlot: (date: LocalDate, time: string) => void;
  onDetailErrors: (errors: DetailsErrors) => void;
  onDone: (token: string) => void;
}) {
  const avail = useAvailability(location.id, when.date, when.party);
  const data = avail.data && avail.data.date === when.date && avail.data.partySize === when.party ? avail.data : undefined;
  const slot = data?.slots.find((s) => s.localTime === when.time) ?? null;
  const rule = data?.paymentRule ?? null;
  const now = useNow();
  const clockReady = useClockReady();

  // Agreement + test card survive a SLOT_TAKEN re-pick; reset when the party (and so the amount) changes.
  const [agreed, setAgreed] = useState(false);
  const [card, setCard] = useState<"none" | "saving" | "saved">("none");
  const [partySeen, setPartySeen] = useState(when.party);
  if (partySeen !== when.party) {
    setPartySeen(when.party);
    setAgreed(false);
    setCard("none");
  }

  // ONE idempotency key per Reserve attempt for a given slot; reused on retry / double tap.
  const slotKey = `${location.id}|${slot?.startsAt ?? ""}|${when.party}`;
  const [attempt, setAttempt] = useState(() => ({ slot: slotKey, key: newIdempotencyKey() }));
  if (attempt.slot !== slotKey) setAttempt({ slot: slotKey, key: newIdempotencyKey() });

  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  // Reserve tapped while the test card is still saving (stress-04): remember the tap and
  // submit as soon as the card is saved, instead of dropping it.
  const [queued, setQueued] = useState(false);
  const [agreeError, setAgreeError] = useState<string | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [taken, setTaken] = useState<{ label: string; details: SlotTakenDetails } | null>(null);
  const [announce, setAnnounce] = useState("");
  const agreeRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLButtonElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const savingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (savingTimer.current) clearTimeout(savingTimer.current);
  }, []);

  const copy =
    rule && slot
      ? policyCopy({
          kind: rule.kind,
          amountPerGuestCents: rule.amountPerGuestCents,
          cancelWindowHours: rule.cancelWindowHours,
          partySize: when.party,
          startsAt: slot.startsAt,
          timeZone: location.timeZone,
          now: clockReady ? now : null,
        })
      : null;

  async function reserve(fromQueue = false) {
    if (pendingRef.current || (queued && !fromQueue) || !slot) return;
    setFailure(null);
    let firstBad: HTMLElement | null = null;
    if (rule) {
      if (!agreed) {
        setAgreeError("Please agree to the policy to reserve.");
        firstBad = agreeRef.current;
      }
      if (!firstBad && card === "saving") {
        setQueued(true);
        setAnnounce("Saving your card, then reserving.");
        return;
      }
      if (card !== "saved") {
        setCardError(copy?.cardMissing ?? "Add a card to hold your table.");
        firstBad = firstBad ?? cardRef.current;
      }
    }
    if (firstBad) {
      firstBad.focus();
      return;
    }
    pendingRef.current = true;
    setPending(true);
    try {
      const r = await actions.booking.create({
        idempotencyKey: attempt.key,
        locationId: location.id,
        startsAt: slot.startsAt,
        partySize: when.party,
        guest: {
          firstName: details.firstName.trim(),
          lastName: details.lastName.trim(),
          phone: details.phone.trim(),
          email: details.email.trim(),
        },
        occasion: details.occasion,
        dietary: serializeDietary(details),
        notes: serializeNotes(details),
        smsConsent: details.smsConsent,
        policyAgreed: rule ? agreed : false,
        ...(rule ? { mockPayment: { useTestCard: true as const } } : {}),
      });
      onDone(r.manageToken);
    } catch (e) {
      if (isApiError(e, "SLOT_TAKEN")) {
        setTaken({ label: slot.label, details: e.details as SlotTakenDetails });
      } else if (isApiError(e, "VALIDATION")) {
        const m = mapServerFields(e.fields);
        if (m.policyAgreed) setAgreeError(m.policyAgreed);
        if (m.mockPayment) setCardError(m.mockPayment);
        if (Object.keys(m.details).length > 0) {
          onDetailErrors(m.details);
        } else if (m.policyAgreed || m.mockPayment) {
          (m.policyAgreed ? agreeRef.current : cardRef.current)?.focus();
        } else {
          setFailure(e.message);
        }
      } else {
        setFailure(isApiError(e) ? e.message : "Something went wrong.");
      }
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  // Submit the queued tap once the card is saved (or drop the queue if the card was removed).
  const reserveRef = useRef(reserve);
  useEffect(() => {
    reserveRef.current = reserve;
  });
  useEffect(() => {
    if (!queued || card === "saving") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot hand-off of the queued tap
    setQueued(false);
    if (card === "saved") void reserveRef.current(true);
  }, [queued, card]);

  function chooseAlternative(s: SlotOption, date: LocalDate) {
    setTaken(null);
    onPickSlot(date, s.localTime);
    setAnnounce(`${s.label} on ${dayLong(date)} selected. Review and tap reserve.`);
    requestAnimationFrame(() => summaryRef.current?.focus());
  }

  const guestLine = `${details.firstName} ${details.lastName}`.trim();
  const dietary = serializeDietary(details);

  return (
    <div className="flex flex-col gap-8">
      <StepHeader ref={headingRef} stepLabel={stepLabel} back={back} title="Review and reserve" />
      <LiveRegion message={announce} />

      <div ref={summaryRef} tabIndex={-1} className="outline-none">
        <GroupHeading
          action={
            <Button variant="plain" size="sm" onClick={() => onEdit("when")} aria-label="Edit time">
              Edit
            </Button>
          }
        >
          Your reservation
        </GroupHeading>
        <GroupedList aria-label="Your reservation">
          <ListRow
            leading={<Icon name="calendar" />}
            title={dayLong(when.date)}
            subtitle={
              slot ? (
                <span className="tabular">
                  {slot.label} · about {formatTurn(slot.durationMin)}
                </span>
              ) : (
                <Skeleton width={120} />
              )
            }
          />
          <ListRow leading={<Icon name="users" />} title={<span className="tabular">{formatParty(when.party)}</span>} />
          <ListRow
            leading={<Icon name="map-pin" />}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {location.name}
              </span>
            }
            subtitle={location.address}
          />
        </GroupedList>
      </div>
      <div>
        <GroupHeading
          action={
            <Button variant="plain" size="sm" onClick={() => onEdit("details")} aria-label="Edit details">
              Edit
            </Button>
          }
        >
          Guest
        </GroupHeading>
        <GroupedList aria-label="Guest">
          <ListRow
            leading={<Icon name="user" />}
            title={guestLine}
            subtitle={
              <span className="tabular [overflow-wrap:anywhere]">
                {details.phone} · {details.email}
              </span>
            }
          />
          {details.occasion !== "none" || dietary ? (
            <ListRow
              leading={<Icon name="sparkle" />}
              title={details.occasion !== "none" ? OCCASION_LABELS[details.occasion] : "Dietary needs"}
              subtitle={dietary || undefined}
            />
          ) : null}
        </GroupedList>
      </div>

      {!data && avail.error ? (
        <Banner
          tone="error"
          title="We couldn't reach the restaurant just now."
          action={
            <Button variant="plain" onClick={() => void avail.refresh()}>
              Try again
            </Button>
          }
        >
          {avail.error.message}
        </Banner>
      ) : null}

      {data && !slot ? (
        <Banner
          tone="warning"
          title="That time isn't on the book any more."
          action={
            <Button variant="plain" onClick={() => onEdit("when")}>
              Choose another time
            </Button>
          }
        />
      ) : null}

      {rule && copy ? (
        <section aria-labelledby="bk-policy" className="flex flex-col gap-3">
          <h2 id="bk-policy" className="text-title-3 text-text-primary">
            {copy.heading}
          </h2>
          <p id="bk-policy-text" className="max-w-[65ch] text-body text-text-primary">
            {data?.policyText}
          </p>
          <ul className="flex flex-col gap-1.5 text-body text-text-primary">
            {copy.totalLine ? <li className="tabular font-semibold">{copy.totalLine}</li> : null}
            <li className="tabular">{copy.deadlineLine}</li>
          </ul>
          <div className="mt-1 rounded-md bg-bg-inset px-4 py-1">
            <Checkbox
              ref={agreeRef}
              id="bk-agree"
              label={POLICY_CHECKBOX_LABEL}
              aria-describedby="bk-policy-text"
              checked={agreed}
              required
              onChange={(e) => {
                setAgreed(e.target.checked);
                if (e.target.checked) setAgreeError(null);
              }}
              error={agreeError ?? undefined}
            />
          </div>
        </section>
      ) : null}

      {rule ? (
        <Card as="section" aria-labelledby="bk-card" padding="md">
          <div className="flex items-center justify-between gap-3">
            <h2 id="bk-card" className="text-headline text-text-primary">
              Card
            </h2>
            <MockBadge>Test mode</MockBadge>
          </div>
          <p className="mt-1 text-footnote text-text-secondary">
            Demo - Square is not connected. No real card is used and nothing is charged.
          </p>
          <div className="mt-3">
            <Button
              ref={cardRef}
              variant={card === "saved" ? "gray" : "tinted"}
              fullWidth
              size="lg"
              aria-pressed={card === "saved"}
              aria-describedby={cardError ? "bk-card-error" : undefined}
              loading={card === "saving"}
              leading={<Icon name={card === "saved" ? "check-circle" : "card"} size={20} />}
              onClick={() => {
                if (card === "saving") return;
                if (card === "saved") {
                  setCard("none");
                  setAnnounce("Test card removed.");
                  return;
                }
                setCard("saving");
                savingTimer.current = setTimeout(() => {
                  setCard("saved");
                  setCardError(null);
                  setAnnounce("Test card ending 1111 saved.");
                }, 600);
              }}
            >
              <span className="tabular">
                {card === "saving"
                  ? "Saving card…"
                  : card === "saved"
                    ? TEST_CARD_LABEL
                    : `Use ${TEST_CARD_LABEL.charAt(0).toLowerCase()}${TEST_CARD_LABEL.slice(1)}`}
              </span>
              {card === "saved" ? <span className="sr-only">, saved (test)</span> : null}
            </Button>
            {card === "saved" ? (
              <p className="mt-2 text-footnote text-text-secondary">Saved with Square (test). Tap again to remove it.</p>
            ) : null}
            <p
              id="bk-card-error"
              aria-live="polite"
              className={cardError ? "mt-2 text-footnote font-medium text-danger-text" : "hidden"}
            >
              {cardError}
            </p>
          </div>
        </Card>
      ) : null}

      {failure ? (
        <Banner tone="error" title="We couldn't complete your reservation. Nothing was charged. Please try again.">
          {failure}
        </Banner>
      ) : null}

      <ActionBar
        summary={
          slot ? (
            <>
              <span className="font-semibold text-text-primary">
                {formatLocalDate(when.date)} · {slot.label}
              </span>{" "}
              · {formatParty(when.party)}
              {copy?.chargeNote ? <span className="block text-footnote">{copy.chargeNote}</span> : null}
            </>
          ) : undefined
        }
      >
        <Button
          size="lg"
          fullWidth
          loading={pending || queued}
          onClick={() => void reserve()}
        >
          {queued
            ? "Saving card…"
            : pending
              ? (copy?.pendingLabel ?? "Reserving…")
              : (copy?.buttonLabel ?? "Reserve table")}
        </Button>
      </ActionBar>

      <SlotTakenSheet
        open={!!taken}
        takenLabel={taken?.label ?? ""}
        party={when.party}
        details={taken?.details ?? null}
        date={when.date}
        onPick={chooseAlternative}
        onClose={() => setTaken(null)}
        onOtherDate={() => {
          setTaken(null);
          onEdit("when");
        }}
      />
    </div>
  );
}
