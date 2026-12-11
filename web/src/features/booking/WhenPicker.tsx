"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { Banner, Button, Card, EmptyState, Icon, Skeleton, Stepper } from "@/components/ui";
import { formatParty, useAvailability } from "@/lib/client";
import type { AvailabilityResult, LocalDate, PublicLocation, SlotOption } from "@/lib/domain/types";
import { DateStrip } from "./DateStrip";
import { LiveRegion, SectionLabel, telHref } from "./parts";
import { TimeGrid } from "./TimeChips";
import { addDays } from "@/lib/domain/time";
import { dayLong, groupSlotsByPeriod, isClosedDay, sellOutNote, weekdayLong, zoneCity } from "./text";

export interface WhenValue {
  party: number;
  date: LocalDate;
  time: string | null; // HH:mm, location zone
}

export interface WhenPickerProps {
  location: PublicLocation;
  value: WhenValue;
  onChange: (patch: Partial<WhenValue>) => void;
  /** Manage token: the guest's own table counts as free. */
  token?: string | null;
  /** startsAt of the booking being changed (labelled "Current"). */
  currentStartsAt?: string | null;
  /** The date was defaulted (not chosen): jump to the first open day if this one has nothing. */
  autoDate?: boolean;
  onAutoDateSettled?: () => void;
  onAvailability?: (result: AvailabilityResult | undefined) => void;
  timesRef?: Ref<HTMLElement>;
  idPrefix?: string;
}

const noopSubscribe = () => () => {};
function readDeviceZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

export { telHref };

/** Party size + date strip + time chips (one screen). Reused by /book step 2 and the /r change sheet. */
export function WhenPicker({
  location,
  value,
  onChange,
  token,
  currentStartsAt,
  autoDate,
  onAutoDateSettled,
  onAvailability,
  timesRef,
  idPrefix = "when",
}: WhenPickerProps) {
  const { party, date, time } = value;
  const max = location.maxOnlinePartySize;
  const tooBig = party > max;
  const avail = useAvailability(location.id, tooBig ? null : date, party, { token });
  const data = avail.data && avail.data.date === date && avail.data.partySize === party ? avail.data : undefined;
  const [announce, setAnnounce] = useState("");
  const deviceZone = useSyncExternalStore(noopSubscribe, readDeviceZone, () => null);
  const announcedFor = useRef<string>("");
  const stepperRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    onAvailability?.(data);
  }, [data, onAvailability]);

  // Defaulted date with nothing left: move to the first day with openings (once).
  useEffect(() => {
    if (!autoDate || !data) return;
    const open = data.slots.some((s) => s.available);
    if (!open && !data.callUs && data.alternatives.length > 0) {
      onChange({ date: data.alternatives[0].date, time: null });
    }
    onAutoDateSettled?.();
  }, [autoDate, data, onChange, onAutoDateSettled]);

  // One polite announcement per loaded (date, party).
  useEffect(() => {
    const key = tooBig ? `big|${party}` : data ? `${data.date}|${data.partySize}` : "";
    if (!key || announcedFor.current === key) return;
    announcedFor.current = key;
    if (tooBig || data?.callUs) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot live-region text
      setAnnounce(`For ${max + 1} or more guests, please call us.`);
      return;
    }
    if (!data) return;
    if (data.closed) {
      setAnnounce(`We're closed on ${dayLong(date)}.`);
      return;
    }
    const n = data.slots.filter((s) => s.available).length;
    setAnnounce(
      n > 0
        ? `${n} ${n === 1 ? "time" : "times"} available for ${formatParty(party)} on ${dayLong(date)}.`
        : `${weekdayLong(date)} is fully booked. Nearby dates shown.`,
    );
  }, [data, tooBig, party, date, max]);

  // Selected time no longer available after a party/date change: clear and say so.
  useEffect(() => {
    if (!data || !time) return;
    const s = data.slots.find((x) => x.localTime === time);
    if (!s || !s.available) {
      onChange({ time: null });
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot live-region text
      setAnnounce(
        `${s?.label ?? time} is no longer available for ${formatParty(party)}. Please choose another time.`,
      );
    }
  }, [data, time, party, onChange]);

  const callUs = tooBig || !!data?.callUs;
  const selectedStartsAt = data?.slots.find((s) => s.localTime === time)?.startsAt ?? null;
  const pickSlot = (s: SlotOption, d: LocalDate = date) => onChange({ date: d, time: s.localTime });
  const showZoneNote = deviceZone !== null && deviceZone !== location.timeZone;

  return (
    <div className="flex flex-col gap-8">
      <LiveRegion message={announce} />
      <section aria-labelledby={`${idPrefix}-guests`}>
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md bg-bg-inset py-1.5 pl-4 pr-1.5">
          <h2 id={`${idPrefix}-guests`} className="text-headline text-text-primary">
            Guests
          </h2>
          <div ref={stepperRef}>
            <Stepper
              label="Guests"
              value={Math.min(party, max + 1)}
              min={location.minPartySize}
              max={max + 1}
              onChange={(n) => onChange({ party: n })}
              formatValue={(n) => (n > max ? `${max + 1}+` : String(n))}
            />
          </div>
        </div>
      </section>

      {callUs ? (
        <Card padding="lg" as="section" aria-labelledby={`${idPrefix}-big`}>
          <h2 id={`${idPrefix}-big`} className="text-headline text-text-primary">
            For {max + 1} or more, let&apos;s plan it together.
          </h2>
          <p className="mt-1 text-subhead text-text-secondary">
            Larger parties need a little arranging. For parties of {max + 1} or more, please call us and we&apos;ll
            take care of everything.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Button href={telHref(location.phone)} size="lg" fullWidth leading={<Icon name="phone" size={18} />}>
              <span className="tabular">Call {location.phone}</span>
            </Button>
            <Button
              variant="plain"
              fullWidth
              onClick={() => stepperRef.current?.querySelector<HTMLButtonElement>("button")?.focus()}
            >
              Change party size
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <section aria-labelledby={`${idPrefix}-date`}>
            <SectionLabel id={`${idPrefix}-date`}>Date</SectionLabel>
            <DateStrip
              today={location.today}
              lastBookable={location.lastBookableDate}
              hours={location.hours}
              value={date}
              onChange={(d) => onChange({ date: d })}
              labelledBy={`${idPrefix}-date`}
            />
            {showZoneNote ? (
              <p className="mt-2.5 text-footnote text-text-secondary">
                Times are shown in {zoneCity(location.timeZone)} time.
              </p>
            ) : null}
          </section>

          <section
            ref={timesRef as Ref<HTMLElement>}
            tabIndex={-1}
            aria-labelledby={`${idPrefix}-times`}
            className="outline-none"
          >
            <SectionLabel id={`${idPrefix}-times`} trailing={dayLong(date)}>
              Times
            </SectionLabel>
            <TimesBody
              loading={!data && !avail.error}
              error={!data && avail.error ? avail.error.message : null}
              onRetry={() => void avail.refresh()}
              data={data}
              location={location}
              date={date}
              party={party}
              selectedStartsAt={selectedStartsAt}
              currentStartsAt={currentStartsAt ?? null}
              onPick={pickSlot}
              onPickDate={(d) => onChange({ date: d, time: null })}
              token={token ?? null}
              idPrefix={idPrefix}
            />
          </section>
        </>
      )}
    </div>
  );
}

function TimesBody({
  loading,
  error,
  onRetry,
  data,
  location,
  date,
  party,
  selectedStartsAt,
  currentStartsAt,
  onPick,
  onPickDate,
  token,
  idPrefix,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  data: AvailabilityResult | undefined;
  location: PublicLocation;
  date: LocalDate;
  party: number;
  selectedStartsAt: string | null;
  currentStartsAt: string | null;
  onPick: (s: SlotOption, d?: LocalDate) => void;
  onPickDate: (d: LocalDate) => void;
  token: string | null;
  idPrefix: string;
}) {
  if (error) {
    return (
      <Banner
        tone="error"
        title="We couldn't reach the restaurant just now."
        action={
          <Button variant="plain" onClick={onRetry}>
            Try again
          </Button>
        }
      >
        {error}
      </Banner>
    );
  }
  if (loading || !data) {
    return (
      <div aria-hidden="true" className="grid grid-cols-[repeat(auto-fill,minmax(max(6rem,22%),1fr))] gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} shape="block" height={48} className="rounded-sm" />
        ))}
      </div>
    );
  }
  if (data.closed) {
    return (
      <Card padding="none">
        <EmptyState
          compact
          icon="calendar"
          titleAs="h3"
          title={`We're closed on ${weekdayLong(date)}s.`}
          body="Choose another day."
        />
      </Card>
    );
  }
  const available = data.slots.filter((s) => s.available);
  // Boss decision (Checkpoint 2): times that are simply gone (already passed, or inside the
  // same-day cutoff) are hidden. Times that are full stay visible but disabled with a reason,
  // so guests can see the evening is busy rather than wonder where 7:30 went.
  const shownSlots = data.slots.filter(
    (s) => s.available || (s.reason !== "past" && s.reason !== "cutoff") || s.startsAt === currentStartsAt,
  );
  const groups = groupSlotsByPeriod(shownSlots, location.hours, date);
  const isToday = date === location.today;

  return (
    <div className="flex flex-col gap-6">
      {available.length === 0 ? (
        data.alternatives.length > 0 ? (
          <Card padding="lg" as="section" aria-labelledby={`${idPrefix}-full`}>
            <h3 id={`${idPrefix}-full`} className="text-headline text-text-primary">
              {isToday ? "Tonight is fully booked online." : `${weekdayLong(date)} is fully booked for ${formatParty(party)}.`}
            </h3>
            <div className="mt-3">
              <NextAvailableButton date={data.alternatives[0].date} onPick={onPickDate} />
            </div>
            <p className="mt-4 text-subhead text-text-secondary">These nearby dates still have tables:</p>
            <div className="mt-2 flex flex-col gap-4">
              {data.alternatives.slice(0, 3).map((alt) => (
                <div key={alt.date}>
                  <p className="mb-2 mt-2 text-subhead font-semibold text-text-primary">{dayLong(alt.date)}</p>
                  <TimeGrid
                    label={`Times on ${dayLong(alt.date)}`}
                    slots={alt.slots.slice(0, 4)}
                    value={null}
                    onChange={(s) => onPick(s, alt.date)}
                    onCard
                  />
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <Card padding="none">
            <EmptyState
              compact
              icon="calendar"
              titleAs="h3"
              title={`We're fully booked for ${formatParty(party)} over the coming days.`}
              body={
                <>
                  Tables sometimes open up. Please call us at <span className="tabular">{location.phone}</span> and
                  we&apos;ll do our best.
                </>
              }
              action={
                <Button variant="tinted" href={telHref(location.phone)}>
                  Call {location.name}
                </Button>
              }
            />
          </Card>
        )
      ) : null}

      {groups.map((g) => (
        <div key={g.key}>
          <h3 className="mb-2 text-subhead font-semibold text-text-primary">{g.label}</h3>
          <TimeGrid
            label={`${g.label} times, ${dayLong(date)}`}
            slots={g.slots}
            value={selectedStartsAt}
            onChange={(s) => onPick(s)}
            currentStartsAt={currentStartsAt}
          />
        </div>
      ))}
      {available.length > 0 && available.length < 4 ? (
        <div className="flex flex-col items-start gap-2">
          <p className="flex items-center gap-1.5 text-footnote text-text-secondary">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-status-reserved-soon" />
            {sellOutNote(available.length, date, location.today)}
          </p>
          <NearlyFullNext location={location} date={date} party={party} token={token} onPick={onPickDate} />
        </div>
      ) : null}
    </div>
  );
}

function NextAvailableButton({ date, onPick }: { date: LocalDate; onPick: (d: LocalDate) => void }) {
  return (
    <Button variant="tinted" onClick={() => onPick(date)} trailing={<Icon name="chevron-right" size={16} />}>
      Next available: {dayLong(date)}
    </Button>
  );
}

/**
 * Only a few times left on this date: look one open day ahead and offer the first
 * date that still has tables (usability-07). One extra availability request, only
 * in this state.
 */
function NearlyFullNext({
  location,
  date,
  party,
  token,
  onPick,
}: {
  location: PublicLocation;
  date: LocalDate;
  party: number;
  token: string | null;
  onPick: (d: LocalDate) => void;
}) {
  let next: LocalDate | null = null;
  for (let i = 1; i <= 14; i++) {
    const d = addDays(date, i);
    if (d > location.lastBookableDate) break;
    if (!isClosedDay(d, location.hours)) {
      next = d;
      break;
    }
  }
  const avail = useAvailability(location.id, next, party, { token });
  const data = avail.data && avail.data.date === next && avail.data.partySize === party ? avail.data : undefined;
  if (!data) return null;
  const target = data.slots.some((s) => s.available) ? data.date : (data.alternatives[0]?.date ?? null);
  if (!target) return null;
  return <NextAvailableButton date={target} onPick={onPick} />;
}
