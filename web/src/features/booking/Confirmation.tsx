"use client";

import Link from "next/link";
import { useEffect, type RefObject } from "react";
import { Banner, Button, EmptyState, Icon, Skeleton } from "@/components/ui";
import { isApiError, usePublicReservation } from "@/lib/client";
import { localDateOf } from "@/lib/domain/time";
import { TelLink } from "./parts";
import { AddToCalendar, ReservationCard } from "./ReservationCard";
import { confirmationDay, confirmationHeadline, dateTimeLong, freeCancelReminder } from "./text";

/** Step 5: "Your table is set for Friday, Aiko." then "Friday, December 11 at 7:00 PM". */
export function Confirmation({
  token,
  headingRef,
  today = null,
}: {
  token: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Location "today": the headline says "tonight" / "tomorrow" / "Friday". */
  today?: string | null;
}) {
  const { data: r, error, refresh } = usePublicReservation(token);

  useEffect(() => {
    if (r) headingRef.current?.focus({ preventScroll: true });
  }, [r, headingRef]);

  if (!r) {
    if (error && isApiError(error, "NOT_FOUND")) {
      return (
        <EmptyState
          titleAs="h1"
          icon="calendar"
          title="We couldn't find that reservation"
          body="The link may be incomplete or expired. Please check the link in your confirmation."
          action={
            <Button href="/book" variant="filled">
              Make a new reservation
            </Button>
          }
        />
      );
    }
    if (error) {
      return (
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
      );
    }
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">
          Loading your reservation
        </span>
        <Skeleton shape="circle" width={32} height={32} />
        <Skeleton width="80%" height={34} />
        <Skeleton shape="block" height={220} className="mt-4 rounded-md" />
      </div>
    );
  }

  const tz = r.location.timeZone;
  // Only say something when it carries information (an occasion we know about).
  const line =
    r.occasion === "birthday"
      ? "We've noted the birthday."
      : r.occasion === "anniversary"
        ? "We've noted the anniversary."
        : null;
  const reminder = freeCancelReminder(r.payment, r.freeCancelUntil, tz, r.canCancelFree, r.createdAt);
  const day = confirmationDay(localDateOf(r.startsAt, tz), today);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col">
        <span className="mb-3 text-success motion-safe:animate-[fade-in_300ms_ease-out]">
          <Icon name="check-circle" size={32} label="Confirmed" />
        </span>
        <h1 ref={headingRef} tabIndex={-1} className="text-title-1 font-brand text-text-primary outline-none">
          {confirmationHeadline(r.guest.firstName, day)}{" "}
          <span className="tabular mt-1 block text-title-3 font-normal text-text-secondary">
            {dateTimeLong(r.startsAt, tz)}
          </span>
        </h1>
        <div aria-hidden="true" className="mb-3 mt-4 h-px w-8 bg-brand-accent opacity-60" />
        {line ? <p className="text-body text-text-secondary">{line}</p> : null}
      </div>

      <ReservationCard r={r} />

      {reminder ? <p className="tabular -mt-4 px-4 text-footnote text-text-secondary">{reminder}</p> : null}

      <div className="flex flex-col gap-3">
        <AddToCalendar r={r} />
        <Button href={`/r/${r.manageToken}`} variant="tinted" size="lg" fullWidth>
          Manage or cancel
        </Button>
      </div>

      <div className="flex flex-col gap-1 text-footnote text-text-secondary">
        <p>
          We&apos;ve sent the details to <span className="[overflow-wrap:anywhere]">{r.guest.email}</span>
          {r.smsConsent ? " and by text" : ""}. Demo: this is a mock message in the{" "}
          <Link href="/ops#outbox" className="font-medium text-accent underline underline-offset-2">
            demo outbox
          </Link>
          ; nothing was really sent.
        </p>
        <p>
          Questions? Call us at{" "}
          <TelLink phone={r.location.phone} />.
        </p>
      </div>
    </div>
  );
}
