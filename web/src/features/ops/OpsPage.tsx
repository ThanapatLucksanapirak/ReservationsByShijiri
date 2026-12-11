"use client";

import { useMemo, useState } from "react";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Badge, Banner, Button, ConfirmDialog, Icon, Skeleton, TextField, useToast } from "@/components/ui";
import {
  actions,
  formatDate,
  formatDateLong,
  formatTime,
  isApiError,
  useClockReady,
  useCurrentLocation,
  useDemoClock,
  useNow,
  useNowMinute,
  useStaffSnapshot,
} from "@/lib/client";
import { addDays, localDateOf, localTimeOf, ms, zonedToUtc } from "@/lib/domain/time";
import type { DemoClock, ID, StaffSnapshot } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";
import { AlertsCenter, EarlierList } from "./AlertsCenter";
import { onlineBookingStatus } from "./engine";
import { NeedsYouStack } from "./NeedsYouStack";
import { Outbox } from "./Outbox";
import { runTick } from "./tick";
import type { TickResult } from "./tickTypes";
import { useAlerts } from "./useAlerts";

function Panel({ title, id, children, action, className }: { title: string; id: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-2", className)}>
      {/* Every /ops column heading sits in the same 44px row, centred, so the headings share one baseline. */}
      <div className="flex min-h-11 items-center justify-between gap-3 px-1">
        <h2 id={id} className="text-title-3 text-text-primary">
          {title}
        </h2>
        {action}
      </div>
      <div className="rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)]">{children}</div>
    </section>
  );
}

/** "Jumped to 6:00 PM · 2 alerts · P2 hold released" */
export function describeJump(clock: DemoClock, tz: string, tick: TickResult | null, locationId: ID): string {
  const parts = [`Jumped to ${formatTime(clock.now, tz)}`];
  if (tick) {
    const raised = tick.raised.filter((a) => a.locationId === locationId && a.kind !== "hold_released").length;
    if (raised) parts.push(`${raised} ${raised === 1 ? "alert" : "alerts"}`);
    for (const h of tick.releasedHolds.filter((x) => x.locationId === locationId)) parts.push(`${h.table} hold released`);
    if (parts.length === 1) parts.push("nothing new");
  }
  return parts.join(" · ");
}

function errorText(e: unknown) {
  return isApiError(e) ? e.message : "Something went wrong. Please try again.";
}

// ------------------------------------------------------------------ clock

function ClockPanel({ locationId, tz }: { locationId: ID; tz: string }) {
  const toast = useToast();
  const demo = useDemoClock();
  const ready = useClockReady();
  const now = useNow();
  const [busy, setBusy] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const simulated = demo.clock ? !demo.clock.isReal : true;
  const today = ready ? localDateOf(now.getTime(), tz) : null;

  const go = async (id: string, fn: () => Promise<DemoClock>) => {
    if (busy) return;
    setBusy(id);
    try {
      const clock = await fn();
      const tick = await runTick({ fresh: true });
      toast({ title: describeJump(clock, tz, tick, locationId), tone: "success", duration: 6000 });
    } catch (e) {
      toast.error("Couldn't change the clock.", errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const jumpTo = (id: string, d: string, t: string) => go(id, () => demo.setTo(zonedToUtc(d, t, tz)));

  const presets = today
    ? [
        { id: "before", label: "Before service", time: "16:30", date: today },
        { id: "rush", label: "Dinner rush", time: "19:00", date: today },
        { id: "last", label: "Last seating", time: "21:00", date: today },
        { id: "tomorrow", label: "Tomorrow", time: "17:00", date: addDays(today, 1) },
      ]
    : [];

  const doReset = async () => {
    setBusy("reset");
    try {
      const { clock } = await actions.demo.reset();
      setResetOpen(false);
      await runTick({ fresh: true });
      toast({ title: "Demo data restored.", description: `Clock set to ${formatTime(clock.now, tz)}. Bookings, waitlist and messages are back to the start.`, tone: "success" });
    } catch (e) {
      toast.error("Couldn't reset the demo.", errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel
      title="Demo clock"
      id="ops-clock"
      action={
        demo.clock && (
          <Badge tone={simulated ? "neutral" : "green"} size="sm" leading={<Icon name="clock" size={12} />}>
            {simulated ? "Demo time" : "Live time"}
          </Badge>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          {ready ? (
            <>
              <p className="tabular text-large-title text-text-primary" aria-live="polite" aria-atomic="true" data-testid="demo-now">
                {formatTime(now.getTime(), tz)}
              </p>
              <p className="text-subhead text-text-secondary">
                {formatDateLong(now.toISOString(), tz)} · {tz.replace(/_/g, " ")}
              </p>
            </>
          ) : (
            <>
              <Skeleton width={140} height={40} />
              <span className="sr-only" role="status">Loading the clock</span>
            </>
          )}
          <p className="mt-2 text-footnote text-text-secondary">
            Every screen and every time rule (late, no-show, over turn, holds, waitlist) follows this clock. Moving it runs the rules at once.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-footnote font-semibold text-text-secondary">Move forward</h3>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "+5", label: "+5 min", min: 5 },
              { id: "+15", label: "+15 min", min: 15 },
              { id: "+60", label: "+1 hour", min: 60 },
            ].map((b) => (
              <Button key={b.id} variant="tinted" loading={busy === b.id} disabled={!ready || (busy !== null && busy !== b.id)} onClick={() => void go(b.id, () => demo.advance(b.min))}>
                <span className="tabular">{b.label}</span>
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-footnote font-semibold text-text-secondary">Jump to</h3>
          <div className="grid grid-cols-2 gap-2">
            {presets.map((p) => (
              <Button
                key={p.id}
                variant="gray"
                loading={busy === p.id}
                disabled={busy !== null && busy !== p.id}
                onClick={() => void jumpTo(p.id, p.date, p.time)}
                aria-label={`Jump to ${p.label}, ${p.id === "tomorrow" ? "tomorrow " : ""}${formatTime(zonedToUtc(p.date, p.time, tz), tz)}`}
              >
                <span className="flex flex-col items-center leading-tight">
                  <span>{p.label}</span>
                  <span className="tabular text-footnote font-normal text-text-secondary">{formatTime(zonedToUtc(p.date, p.time, tz), tz)}</span>
                </span>
              </Button>
            ))}
          </div>
        </div>

        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const d = date || today;
            const t = time || (ready ? localTimeOf(now.getTime(), tz) : "");
            if (!d || !t) return;
            void jumpTo("exact", d, t);
          }}
        >
          <h3 className="text-footnote font-semibold text-text-secondary">Exact time ({tz.split("/").pop()?.replace(/_/g, " ")} time)</h3>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
            <TextField type="date" label="Date" value={date || today || ""} onChange={(e) => setDate(e.target.value)} />
            <TextField type="time" label="Time" value={time || (ready ? localTimeOf(now.getTime(), tz) : "")} onChange={(e) => setTime(e.target.value)} step={300} />
            <Button type="submit" variant="filled" loading={busy === "exact"} disabled={busy !== null && busy !== "exact"}>
              Set
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2 border-t border-separator pt-3">
          <Button variant="plain" leading={<Icon name="refresh" size={18} />} loading={busy === "real"} disabled={busy !== null && busy !== "real"} onClick={() => void go("real", () => demo.realTime())}>
            Use real time
          </Button>
          <Button variant="plainDestructive" leading={<Icon name="trash" size={18} />} disabled={busy !== null} onClick={() => setResetOpen(true)}>
            Reset demo data
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => void doReset()}
        loading={busy === "reset"}
        destructive
        title="Reset the demo?"
        description="Every booking, waitlist party, alert, message and admin change made in this demo goes back to the start, and the clock returns to 5:40 PM. This affects every device using the demo."
        confirmLabel="Reset demo"
        cancelLabel="Keep my changes"
      />
    </Panel>
  );
}

// ------------------------------------------------------------------ online booking

function OnlineStatusPanel({ snap }: { snap: StaffSnapshot }) {
  const minute = useNowMinute();
  const ready = useClockReady();
  const now = ready ? minute.toISOString() : snap.clock.now;
  const status = useMemo(() => onlineBookingStatus(snap.config, snap, now), [snap, now]);
  const tz = snap.config.location.timeZone;
  const rules = snap.config.bookingRules;
  const open = !!status.nextSlot;
  return (
    <Panel
      title="Online booking"
      id="ops-online"
      action={
        <Badge tone={open ? "green" : "neutral"} size="sm" leading={<Icon name={open ? "check-circle" : "lock"} size={12} />}>
          {open ? "Open tonight" : status.closedToday ? "Closed today" : "Closed for tonight"}
        </Badge>
      }
    >
      <p className="text-callout text-text-primary">{status.summary}</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-subhead">
        <dt className="text-text-secondary">Next online table for 2</dt>
        <dd className="tabular text-right text-text-primary">{status.nextSlot ? status.nextSlot.label : "None tonight"}</dd>
        <dt className="text-text-secondary">Same-day cutoff</dt>
        <dd className="tabular text-right text-text-primary">
          {rules.sameDayCutoffMin} min before · now {formatTime(status.cutoffAt, tz)}
        </dd>
        {status.nextDay && !open && (
          <>
            <dt className="text-text-secondary">Next opening</dt>
            <dd className="tabular text-right text-text-primary">
              {formatDateLong(status.nextDay.date)} · {status.nextDay.slot.label}
            </dd>
          </>
        )}
        <dt className="text-text-secondary">Held tables release</dt>
        <dd className="tabular text-right text-text-primary">{rules.holdReleaseMin} min before the hold</dd>
      </dl>
      <p className="mt-3 text-caption text-text-tertiary">Rules · Admin › Booking rules</p>
    </Panel>
  );
}

// ------------------------------------------------------------------ audit

function AuditLog({ snap }: { snap: StaffSnapshot }) {
  const tz = snap.config.location.timeZone;
  const rows = useMemo(() => [...snap.audit].sort((a, b) => ms(b.at) - ms(a.at)).slice(0, 100), [snap.audit]);
  const today = localDateOf(snap.clock.now, tz);
  return (
    <section aria-labelledby="ops-audit" className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between px-1">
        <h2 id="ops-audit" className="text-title-3 text-text-primary">
          Activity log
        </h2>
        <span className="text-footnote text-text-secondary">Latest {rows.length}</span>
      </div>
      <ol aria-label="Activity, newest first" className="overflow-hidden rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">
        {rows.map((a, i) => (
          <li key={a.id} className={cn("flex items-baseline gap-3 px-4 py-2", i > 0 && "border-t border-separator")}>
            <span className="tabular w-[92px] shrink-0 text-footnote text-text-secondary">
              {localDateOf(a.at, tz) === today ? formatTime(a.at, tz) : formatDate(a.at, tz)}
            </span>
            <span className="min-w-0 flex-1 text-subhead text-text-primary [overflow-wrap:anywhere]">{a.summary}</span>
            <span className="hidden shrink-0 text-caption text-text-tertiary md:inline">
              {a.actor === "system" ? "System" : a.actor === "guest" ? "Guest" : a.role ? a.role[0].toUpperCase() + a.role.slice(1) : "Staff"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ------------------------------------------------------------------ page

function AlertsPanel({ locationId, tz }: { locationId: ID; tz: string }) {
  const { needsYou, info, earlier } = useAlerts(locationId);
  return (
    <section aria-labelledby="ops-alerts" className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center gap-2 px-1">
        <h2 id="ops-alerts" className="text-title-3 text-text-primary">
          Alerts
        </h2>
        <AlertsCenter locationId={locationId} />
      </div>
      {needsYou.length === 0 && (
        <div className="flex items-center gap-3 rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)]">
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-status-available-bg text-status-available-text">
            <Icon name="check-circle" size={20} />
          </span>
          <div>
            <p className="text-headline text-text-primary">Nothing needs you</p>
            <p className="text-subhead text-text-secondary">
              {info.length > 0 ? `${info.length} for your information in the bell.` : "Move the clock forward to see the time rules at work."}
            </p>
          </div>
        </div>
      )}
      <NeedsYouStack locationId={locationId} max={3} />
      {earlier.length > 0 && <EarlierList alerts={earlier.slice(0, 15)} tz={tz} title="Resolved and dismissed" />}
    </section>
  );
}

export function OpsPage() {
  const { locationId, location } = useCurrentLocation();
  const { data: snap, error, refresh } = useStaffSnapshot(locationId);
  const tz = snap?.config.location.timeZone ?? location?.timeZone ?? "America/New_York";

  return (
    <>
      <PageHeader
        eyebrow={location ? `${location.name}${location.isMock ? " · Mock location" : ""}` : undefined}
        title="Demo tools"
        subtitle="Move the clock, watch the time rules, read the mock messages, reset."
      />
      <PageBody width="wide">
        {error && !snap && (
          <Banner tone="error" title="Can't reach the demo server." action={<Button size="sm" variant="gray" onClick={() => void refresh()}>Try again</Button>}>
            {error.message}
          </Banner>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6">
            <ClockPanel locationId={locationId} tz={tz} />
            {snap ? <OnlineStatusPanel snap={snap} /> : <Skeleton height={180} shape="block" />}
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <AlertsPanel locationId={locationId} tz={tz} />
          </div>
        </div>
        {snap ? <Outbox snap={snap} /> : <Skeleton height={240} shape="block" />}
        {snap && <AuditLog snap={snap} />}
      </PageBody>
    </>
  );
}
