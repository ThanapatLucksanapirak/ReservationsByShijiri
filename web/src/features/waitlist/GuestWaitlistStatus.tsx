"use client";

import { useEffect, useRef, useState } from "react";
import { Banner, Button, Card, ConfirmDialog, EmptyState, Icon, Skeleton, StatusPill, useToast } from "@/components/ui";
import {
  actions,
  formatTime,
  isApiError,
  useClockReady,
  useNowMinute,
  useWaitlistStatus,
} from "@/lib/client";
import type { PublicWaitlistStatus } from "@/lib/domain/types";
import { GUEST_CAPPED_NOTE, RUNNING_LONG_TEXT, guestAnnouncement, guestWaitView, leftCopy } from "./model";

const STALE_BANNER_MS = 60_000;

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/**
 * Real-time "Updated just now / 2 min ago" bookkeeping. This is network freshness (wall
 * clock), not restaurant time, so it deliberately does not use the demo clock.
 */
function useFreshness(data: PublicWaitlistStatus | undefined, error: Error | null | undefined): number {
  const lastOk = useRef<number | null>(null);
  const [ageMs, setAgeMs] = useState(0);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- track when fresh data last arrived */
    if (data && !error) {
      lastOk.current = Date.now();
      setAgeMs(0);
    } else if (error && lastOk.current !== null) {
      setAgeMs(Date.now() - lastOk.current);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [data, error]);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (lastOk.current !== null) setAgeMs(Date.now() - lastOk.current);
    }, 10_000);
    return () => window.clearInterval(id);
  }, []);
  return ageMs;
}

/** /w/[token]: the guest's live place in line (guest-flow.md §5). */
export function GuestWaitlistStatus({ token }: { token: string }) {
  const { data: st, error, refresh } = useWaitlistStatus(token);
  const toast = useToast();
  const now = useNowMinute();
  const clockReady = useClockReady();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const ageMs = useFreshness(st, error);

  // Live regions: only meaningful changes. Assertive once on the switch to notified.
  const [politeMsg, setPoliteMsg] = useState("");
  const [assertiveMsg, setAssertiveMsg] = useState("");
  const prev = useRef<{ status: string; ahead: number; range: string } | null>(null);

  const view = st && clockReady ? guestWaitView(st, now.getTime()) : null;
  const statusKey = st ? `${st.status}|${st.leftReason ?? ""}` : error && isApiError(error, "NOT_FOUND") ? "not_found" : "";

  useEffect(() => {
    if (!statusKey) return;
    headingRef.current?.focus({ preventScroll: true });
  }, [statusKey]);

  useEffect(() => {
    if (!st || !view) return; // wait for the demo clock so the first real values are not "changes"
    const range = view.rangeText;
    const p = prev.current;
    prev.current = { status: st.status, ahead: st.partiesAhead, range };
    if (!p) return;
    if (st.status === "notified" && p.status !== "notified") {
      setAssertiveMsg(`Your table is ready. Please come to the host stand within ${st.notifyGraceMin} minutes.`);
    } else if (st.status === "waiting" && range && (p.ahead !== st.partiesAhead || p.range !== range)) {
      setPoliteMsg(guestAnnouncement(st.partiesAhead, range));
    }
  }, [st, view]);

  useEffect(() => {
    document.title = st?.status === "notified" ? "Table ready · Shijiri" : "Your place in line · Shijiri";
  }, [st?.status]);

  async function leave() {
    setLeaving(true);
    setLeaveError(null);
    try {
      await actions.waitlist.leaveByToken(token);
      await refresh();
      setConfirmOpen(false);
      toast.success("You've left the waitlist.");
    } catch (e) {
      setLeaveError(isApiError(e) ? e.message : "That didn't go through. Please try again.");
    } finally {
      setLeaving(false);
    }
  }

  const regions = (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {politeMsg}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {assertiveMsg}
      </div>
    </>
  );

  if (!st) {
    if (error && isApiError(error, "NOT_FOUND")) {
      return (
        <div className="flex flex-col gap-6">
          <h1 ref={headingRef} tabIndex={-1} className="text-guest-display font-brand outline-none">
            We couldn&apos;t find that waitlist spot
          </h1>
          <EmptyState
            icon="hourglass"
            titleAs="p"
            title="The link may be incomplete or expired."
            body="Please see the host."
          />
        </div>
      );
    }
    if (error) {
      return (
        <div className="flex flex-col gap-6">
          <h1 ref={headingRef} tabIndex={-1} className="text-guest-display font-brand outline-none">
            Your place in line
          </h1>
          <Banner
            tone="warning"
            title="We can't update right now."
            action={
              <Button variant="plain" onClick={() => void refresh()}>
                Try again
              </Button>
            }
          >
            Your place in line is safe.
          </Banner>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">
          Loading your place in line
        </span>
        <Skeleton width="80%" height={40} />
        <Skeleton width={96} height={24} />
        <Skeleton shape="block" height={220} className="mt-4 rounded-md" />
      </div>
    );
  }

  const tz = st.location.timeZone;
  const name = st.name;
  const connectionLost = !!error;
  const showStaleBanner = connectionLost && ageMs > STALE_BANNER_MS;
  const bookHref = `/book?loc=${encodeURIComponent(st.location.id)}`;

  let heading: string;
  let pill: React.ReactNode;
  let body: React.ReactNode = null;
  let card: React.ReactNode = null;
  let actionsNode: React.ReactNode = null;
  const leaveButton = (
    <Button variant="plainDestructive" size="lg" fullWidth onClick={() => setConfirmOpen(true)}>
      Leave the waitlist
    </Button>
  );

  if (st.status === "waiting") {
    heading = `You're on the waitlist, ${name}`;
    pill = <StatusPill kind="waiting" size="md" />;
    card = (
      <Card padding="lg" className="flex flex-col items-center gap-1 text-center">
        {st.partiesAhead > 0 ? (
          <>
            <p className="tabular text-[clamp(44px,14vw,56px)] font-bold leading-none tracking-tight text-text-primary">
              {st.partiesAhead}
            </p>
            <p className="text-subhead text-text-secondary">
              {st.partiesAhead === 1 ? "party ahead of you" : "parties ahead of you"}
            </p>
          </>
        ) : (
          <p className="text-title-2">You&apos;re next.</p>
        )}
        {view && <p className="tabular mt-4 text-title-3">{view.rangeText}</p>}
        {view?.capped && <p className="max-w-[32ch] text-subhead text-text-secondary">{GUEST_CAPPED_NOTE}</p>}
        {view?.estimateText && <p className="tabular text-subhead text-text-secondary">{view.estimateText}</p>}
        {view?.runningLong && !view.capped && <p className="mt-2 max-w-[32ch] text-subhead text-text-secondary">{RUNNING_LONG_TEXT}</p>}
        <Freshness ageMs={ageMs} lost={connectionLost} />
      </Card>
    );
    body = (
      <p className="text-callout text-text-secondary">
        {st.hasPhone ? (
          <>
            We&apos;ll text you when your table is ready. Please be back within{" "}
            <span className="tabular">{st.notifyGraceMin}</span> minutes of our text.
          </>
        ) : (
          <>Keep this page open. It will update when your table is ready.</>
        )}
      </p>
    );
    actionsNode = leaveButton;
  } else if (st.status === "notified") {
    heading = `Your table is ready, ${name}`;
    pill = <StatusPill kind="notified" size="md" label="Table ready" />;
    card = (
      <Card padding="lg" className="flex flex-col items-center gap-2 text-center">
        <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-waitlist-notified-bg text-waitlist-notified-text">
          <Icon name="bell" size={28} />
        </span>
        <p className="text-title-3">
          Please come to the host stand within <span className="tabular">{st.notifyGraceMin}</span> minutes.
        </p>
        {st.notifiedAt && (
          <p className="tabular text-footnote text-text-secondary">Ready since {formatTime(st.notifiedAt, tz)}</p>
        )}
        <Freshness ageMs={ageMs} lost={connectionLost} />
      </Card>
    );
    actionsNode = leaveButton;
  } else if (st.status === "seated") {
    heading = `Enjoy your evening, ${name}`;
    pill = <StatusPill kind="seated" size="md" />;
    body = <p className="text-body text-text-secondary">You&apos;re seated. Thank you for waiting.</p>;
  } else {
    const c = leftCopy(st.leftReason);
    heading = c.heading;
    pill = <StatusPill kind="left" size="md" />;
    body = <p className="text-body text-text-secondary">{c.body}</p>;
    actionsNode = (
      <Button href={bookHref} size="lg" fullWidth>
        Book a table
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {regions}
      <div className="flex min-w-0 flex-col items-start">
        <h1 ref={headingRef} tabIndex={-1} className="w-full min-w-0 max-w-full text-guest-display font-brand text-text-primary outline-none [overflow-wrap:anywhere] [hyphens:auto]">
          {heading}
        </h1>
        <div aria-hidden="true" className="mb-3 mt-4 h-px w-8 bg-brand-accent opacity-60" />
        <span className="inline-flex items-center gap-2">
          <span className="sr-only">Status:</span>
          {pill}
        </span>
      </div>

      {showStaleBanner && (
        <Banner
          tone="warning"
          title="We can't update right now."
          action={
            <Button variant="plain" onClick={() => void refresh()}>
              Try again
            </Button>
          }
        >
          Your place in line is safe.
        </Banner>
      )}

      {card}
      {body}

      <p className="tabular text-subhead text-text-secondary">
        Party of {st.partySize} · joined at {formatTime(st.joinedAt, tz)}
      </p>

      {actionsNode && <div className="flex flex-col gap-3">{actionsNode}</div>}

      <Card padding="md" className="flex flex-col gap-1">
        <p className="text-headline">{st.location.name}</p>
        {st.location.address && <p className="text-subhead text-text-secondary">{st.location.address}</p>}
        {st.location.phone && (
          <p className="text-subhead">
            Questions?{" "}
            <a
              href={telHref(st.location.phone)}
              className="tabular inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-2"
            >
              Call {st.location.phone}
            </a>
          </p>
        )}
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => {
          setConfirmOpen(false);
          setLeaveError(null);
        }}
        onConfirm={() => void leave()}
        title="Leave the waitlist?"
        description="Your place will go to the next party."
        confirmLabel="Leave waitlist"
        cancelLabel="Stay on the list"
        destructive
        loading={leaving}
      >
        {leaveError && <p className="text-footnote text-danger-text">{leaveError}</p>}
      </ConfirmDialog>
    </div>
  );
}

function Freshness({ ageMs, lost }: { ageMs: number; lost: boolean }) {
  const min = Math.floor(ageMs / 60_000);
  const text = min < 1 ? "Updated just now" : `Updated ${min} min ago`;
  return (
    <p className="tabular mt-3 inline-flex items-center gap-1.5 text-footnote text-text-secondary">
      {lost && <Icon name="alert" size={14} className="text-warning" />}
      {text}
      {lost && <span> · Reconnecting…</span>}
    </p>
  );
}
