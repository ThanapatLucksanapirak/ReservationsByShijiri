"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner, Button, Card, EmptyState, GroupedList, ListRow, Skeleton } from "@/components/ui";
import { formatLocalDate, formatLocalTime, formatParty, useAvailability, useClockReady, useNow, usePublicLocations } from "@/lib/client";
import { hasErrors } from "@/lib/domain/validation";
import type { AvailabilityResult, PublicLocation } from "@/lib/domain/types";
import { Confirmation } from "./Confirmation";
import { DetailsStep } from "./DetailsStep";
import { EMPTY_DETAILS, validateDetails, type DetailsErrors, type DetailsForm } from "./details";
import { ActionBar, LiveRegion, StepHeader } from "./parts";
import { ReserveStep } from "./ReserveStep";
import { cancelWindowNote, formatTurn } from "./text";
import {
  backLabel,
  bookHref,
  DEFAULT_PARTY,
  parseBookingQuery,
  previousStep,
  resolveStep,
  STEP_HEADINGS,
  stepLabel,
  type BookingQuery,
  type BookStep,
} from "./url-state";
import { WhenPicker, type WhenValue } from "./WhenPicker";

const STORAGE_KEY = "shijiri.book.details.v1";

function loadDetails(): DetailsForm {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_DETAILS;
    const parsed = JSON.parse(raw) as Partial<DetailsForm>;
    return { ...EMPTY_DETAILS, ...parsed };
  } catch {
    return EMPTY_DETAILS;
  }
}

export function clearSavedDetails() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** The whole /book flow. State lives in the URL (+ the details form in sessionStorage). */
export function BookFlow() {
  const sp = useSearchParams();
  const router = useRouter();
  const q = useMemo(() => parseBookingQuery(sp), [sp]);
  const qRef = useRef(q);
  useEffect(() => {
    qRef.current = q;
  }, [q]);

  const locs = usePublicLocations();
  const list = useMemo(() => locs.data ?? [], [locs.data]);
  const onlyOne = list.length === 1 ? list[0] : null;
  const [initialHadLoc] = useState(() => q.loc !== null && q.step !== "where");
  const skipWhere = list.length <= 1 || initialHadLoc;
  const location: PublicLocation | null = list.find((l) => l.id === q.loc) ?? null;

  const [details, setDetails] = useState<DetailsForm>(EMPTY_DETAILS);
  const [detailsLoaded, setDetailsLoaded] = useState(false);
  const [serverDetailErrors, setServerDetailErrors] = useState<DetailsErrors>({});
  useEffect(() => {
    // Restore the form for this tab (sessionStorage is browser-only).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDetails(loadDetails());
    setDetailsLoaded(true);
  }, []);
  useEffect(() => {
    if (!detailsLoaded) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(details));
    } catch {
      /* storage unavailable */
    }
  }, [details, detailsLoaded]);

  const detailsComplete = !hasErrors(validateDetails(details));
  const step: BookStep = resolveStep(q, { hasLocation: !!location, skipWhere, detailsComplete });

  const go = useCallback(
    (patch: Partial<BookingQuery>, opts: { replace?: boolean } = {}) => {
      const next = { ...qRef.current, ...patch };
      qRef.current = next;
      const href = bookHref(next);
      if (opts.replace) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    },
    [router],
  );

  // A time that arrived in the URL (deep link, refresh, Back into /book) is checked against
  // availability ONCE, as soon as it loads (glitches-05). If it is not offered, the guest goes
  // back to the time step with a plain notice; the "just taken" sheet stays for a real race
  // at submit. Times picked on this page are never re-checked here.
  const [urlTimeChecked, setUrlTimeChecked] = useState(() => q.time === null || q.step === "done");
  const [timeNotice, setTimeNotice] = useState(false);
  const checkParty = location ? (q.party ?? Math.max(DEFAULT_PARTY, location.minPartySize)) : null;
  const checkDate = location
    ? q.date && q.date >= location.today && q.date <= location.lastBookableDate
      ? q.date
      : location.today
    : null;
  const checking = !urlTimeChecked && !!location && q.time !== null;
  const urlAvail = useAvailability(checking ? location?.id : null, checkDate, checkParty);
  useEffect(() => {
    if (!checking) return;
    if (urlAvail.error && !urlAvail.data) {
      // Can't check (offline): let the flow carry on; submit still guards the slot.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot check result
      setUrlTimeChecked(true);
      return;
    }
    const d = urlAvail.data;
    if (!d || d.date !== checkDate || d.partySize !== checkParty) return;
    setUrlTimeChecked(true);
    const offered = d.slots.some((x) => x.localTime === q.time && x.available);
    if (!offered) {
      setTimeNotice(true);
      go({ time: null, step: "when" }, { replace: true });
    }
  }, [checking, urlAvail.data, urlAvail.error, checkDate, checkParty, q.time, go]);

  // A deep link that skipped a required choice: pin the URL to the step actually shown,
  // so completing that step does not jump ahead on its own.
  useEffect(() => {
    if (!detailsLoaded || locs.isLoading) return;
    if (q.step && q.step !== "done" && q.step !== step && step !== "where") go({ step }, { replace: true });
  }, [q.step, step, detailsLoaded, locs.isLoading, go]);

  // Booking complete: forget the form for this tab.
  useEffect(() => {
    if (step !== "done" || !detailsLoaded) return;
    clearSavedDetails();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset after leaving the form
    setDetails(EMPTY_DETAILS);
  }, [step, detailsLoaded]);

  // Exactly one location and none in the URL: use it (Where is skipped).
  useEffect(() => {
    if (!q.loc && onlyOne && q.step !== "done") go({ loc: onlyOne.id }, { replace: true });
  }, [q.loc, q.step, onlyOne, go]);

  // Step change: scroll to top, focus the <h1>, update the document title.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const ready = !locs.isLoading || list.length > 0;
  useEffect(() => {
    if (!ready || !detailsLoaded) return;
    document.title = `${STEP_HEADINGS[step]} · Book · Shijiri`;
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step, ready, detailsLoaded]);

  const prev = previousStep(step, skipWhere);
  // In-page Back pushes the previous step, so it works the same for deep links.
  const backTo = (to: BookStep) => ({ label: backLabel(to), onClick: () => go({ step: to }) });

  if (locs.error && list.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 ref={headingRef} tabIndex={-1} className="text-guest-display font-brand outline-none">
          Book a table
        </h1>
        <Banner
          tone="error"
          title="We couldn't reach the restaurant just now."
          action={
            <Button variant="plain" onClick={() => void locs.refresh()}>
              Try again
            </Button>
          }
        >
          {locs.error.message}
        </Banner>
      </div>
    );
  }

  // Hold the later steps back until a time from the URL has been checked (no flash of a form
  // the guest would then be sent away from).
  const holdForCheck = checking && (step === "details" || step === "reserve");
  if (!ready || !detailsLoaded || holdForCheck) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">
          Loading
        </span>
        <Skeleton width={90} height={16} />
        <Skeleton width="70%" height={40} />
        <Skeleton shape="block" height={56} className="mt-6 rounded-md" />
        <Skeleton shape="block" height={76} className="rounded-md" />
      </div>
    );
  }

  if (step === "done" && q.token) {
    return <Confirmation token={q.token} headingRef={headingRef} today={location?.today ?? onlyOne?.today ?? null} />;
  }

  if (step === "where" || !location) {
    return (
      <WhereStep
        headingRef={headingRef}
        locations={list}
        stepLabel={stepLabel("where", skipWhere)}
        unknownLoc={q.loc !== null && !location}
        onPick={(l) => go({ loc: l.id, step: "when", time: null })}
      />
    );
  }

  const whenValue: WhenValue = {
    party: q.party ?? Math.max(DEFAULT_PARTY, location.minPartySize),
    date:
      q.date && q.date >= location.today && q.date <= location.lastBookableDate ? q.date : location.today,
    time: q.time,
  };

  const locationAside = (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-subhead text-text-secondary">
      <span className="font-semibold text-text-primary">{location.name}</span>
      <Button
        variant="plain"
        size="sm"
        onClick={() => go({ step: "where" })}
        aria-label={`Change location (now ${location.name})`}
      >
        Change
      </Button>
    </p>
  );

  if (step === "when") {
    return (
      <WhenStep
        headingRef={headingRef}
        location={location}
        value={whenValue}
        notice={timeNotice ? "That time is no longer available. Please choose another." : null}
        autoDate={!q.date}
        stepLabel={stepLabel("when", skipWhere)}
        back={prev ? backTo(prev) : null}
        aside={locationAside}
        onChange={(patch) => {
          const next: Partial<BookingQuery> = {};
          if (patch.party !== undefined) next.party = patch.party;
          if (patch.date !== undefined) next.date = patch.date;
          if (patch.time !== undefined) next.time = patch.time;
          if (patch.time) setTimeNotice(false);
          go(next, { replace: true });
        }}
        onContinue={() => {
          go({ party: whenValue.party, date: whenValue.date, step: "details" });
        }}
      />
    );
  }

  if (step === "details") {
    return (
      <DetailsStep
        headingRef={headingRef}
        stepLabel={stepLabel("details", skipWhere)}
        back={backTo("when")}
        value={details}
        onChange={setDetails}
        serverErrors={serverDetailErrors}
        summary={`${formatLocalDate(whenValue.date)} · ${whenValue.time ? formatLocalTime(whenValue.time) : ""} · ${formatParty(whenValue.party)}`}
        onContinue={() => {
          setServerDetailErrors({});
          go({ step: "reserve" });
        }}
      />
    );
  }

  return (
    <ReserveStep
      headingRef={headingRef}
      stepLabel={stepLabel("reserve", skipWhere)}
      back={backTo("details")}
      location={location}
      when={whenValue}
      details={details}
      onEdit={(to) => go({ step: to })}
      onPickSlot={(date, time) => go({ date, time }, { replace: true })}
      onDetailErrors={(errs) => {
        setServerDetailErrors(errs);
        go({ step: "details" });
      }}
      onDone={(token) => {
        // The form is cleared once the confirmation is on screen (see the "done" effect).
        router.replace(bookHref({ loc: location.id, step: "done", token }), { scroll: false });
      }}
    />
  );
}

function WhereStep({
  headingRef,
  locations,
  stepLabel: label,
  unknownLoc,
  onPick,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  locations: PublicLocation[];
  stepLabel: string | null;
  unknownLoc: boolean;
  onPick: (l: PublicLocation) => void;
}) {
  return (
    <div className="flex flex-col gap-8">
      <StepHeader ref={headingRef} stepLabel={label} title="Choose a location" />
      {unknownLoc ? (
        <Banner tone="info">That location link isn&apos;t available. Please choose a location below.</Banner>
      ) : null}
      {locations.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon="calendar"
            titleAs="h2"
            title="Online booking is resting for now."
            body="Please call us and we'll find you a table."
          />
        </Card>
      ) : (
        <GroupedList
          aria-label="Locations"
          footer="Each location keeps its own book. Your details stay with Shijiri."
        >
          {locations.map((l) => (
            <ListRow
              key={l.id}
              onClick={() => onPick(l)}
              chevron
              aria-label={`${l.name}${l.isMock ? " (demo location)" : ""}, ${l.address}, ${l.hoursSummary.join("; ")}`}
              title={
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {l.name}
                </span>
              }
              subtitle={l.address}
            >
              {l.hoursSummary.map((h) => (
                <span key={h} className="tabular text-subhead text-text-secondary">
                  {h}
                </span>
              ))}
            </ListRow>
          ))}
        </GroupedList>
      )}
    </div>
  );
}

function WhenStep({
  headingRef,
  location,
  value,
  notice,
  autoDate,
  stepLabel: label,
  back,
  aside,
  onChange,
  onContinue,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  location: PublicLocation;
  value: WhenValue;
  /** Inline notice above the picker (e.g. a URL time that is no longer offered). */
  notice: string | null;
  autoDate: boolean;
  stepLabel: string | null;
  back: { label: string; onClick: () => void } | null;
  aside: React.ReactNode;
  onChange: (patch: Partial<WhenValue>) => void;
  onContinue: () => void;
}) {
  const [avail, setAvail] = useState<AvailabilityResult | undefined>(undefined);
  const [autoSettled, setAutoSettled] = useState(false);
  const [nudge, setNudge] = useState("");
  const timesRef = useRef<HTMLElement>(null);
  const duration = avail?.slots[0]?.durationMin ?? avail?.alternatives[0]?.slots[0]?.durationMin;
  const callUs = value.party > location.maxOnlinePartySize || !!avail?.callUs;
  const selected = avail?.slots.find((s) => s.localTime === value.time && s.available);
  const now = useNow();
  const clockReady = useClockReady();
  // G6: the cancellation terms sit beside the chosen time, before any typing.
  const windowNote = selected
    ? cancelWindowNote({
        rule: avail?.paymentRule ?? null,
        startsAt: selected.startsAt,
        timeZone: location.timeZone,
        nowMs: clockReady ? now.getTime() : null,
      })
    : null;

  const onAvailability = useCallback((r: AvailabilityResult | undefined) => setAvail(r), []);
  const onAutoDateSettled = useCallback(() => setAutoSettled(true), []);

  return (
    <div className="flex flex-col gap-8">
      <StepHeader
        ref={headingRef}
        stepLabel={label}
        back={back}
        title={STEP_HEADINGS.when}
        intro={
          <>
            Choose your party and a time.
            {duration && !callUs ? ` Your table is yours for about ${formatTurn(duration)}.` : ""}
          </>
        }
        aside={aside}
      />
      {notice ? <Banner tone="warning" title={notice} /> : null}
      <WhenPicker
        location={location}
        value={value}
        onChange={onChange}
        autoDate={autoDate && !autoSettled}
        onAutoDateSettled={onAutoDateSettled}
        onAvailability={onAvailability}
        timesRef={timesRef}
        idPrefix="book"
      />
      <LiveRegion message={nudge} />
      {callUs ? null : (
        <ActionBar
          summary={
            selected ? (
              <>
                <span className="font-semibold text-text-primary">
                  {formatLocalDate(value.date)} · {selected.label}
                </span>{" "}
                · {formatParty(value.party)}
                {windowNote ? <span className="block text-footnote">{windowNote}</span> : null}
              </>
            ) : (
              "Choose a time to continue"
            )
          }
        >
          <Button
            size="lg"
            fullWidth
            onClick={() => {
              if (!selected) {
                timesRef.current?.scrollIntoView({ block: "start" });
                const chip = timesRef.current?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]');
                (chip ?? timesRef.current)?.focus();
                setNudge("");
                setTimeout(() => setNudge("Choose a time to continue."), 50);
                return;
              }
              onContinue();
            }}
          >
            Continue
          </Button>
        </ActionBar>
      )}
    </div>
  );
}
