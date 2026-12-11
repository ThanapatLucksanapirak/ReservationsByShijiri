"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { EmptyState, GroupedList, Icon, MockBadge, Skeleton } from "@/components/ui";
import { isApiError, useStaffSnapshot } from "@/lib/client";
import type { ID } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";
import { SECTIONS, timeZoneLabel } from "./model";

/**
 * /admin/locations/[id] frame (iOS Settings pattern):
 * - >= 1024px: section list on the left, the section on the right
 *   (the index URL shows Details).
 * - < 1024px: the index URL is the section list; a section URL is a pushed
 *   detail with a Back link.
 */
export function LocationEditorFrame({ locationId, children }: { locationId: ID; children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const snap = useStaffSnapshot(locationId);
  const location = snap.data?.config.location;
  const current = segment ?? "details";

  if (!snap.data && isApiError(snap.error, "NOT_FOUND")) {
    return (
      <div className="px-4 py-10 md:px-6">
        <EmptyState
          icon="map-pin"
          titleAs="h1"
          title="This location doesn't exist"
          body="It may have been removed when the demo data was reset."
          action={
            <Link href="/admin" className="inline-flex min-h-11 items-center font-semibold text-accent">
              Back to locations
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col lg:flex-row">
      <nav
        aria-label="Location settings"
        className={cn(
          "shrink-0 flex-col gap-4 px-4 pb-6 pt-5 md:px-6 lg:sticky lg:top-[52px] lg:max-h-[calc(100dvh-52px)] lg:w-[248px] lg:self-start lg:overflow-y-auto lg:px-3 lg:pt-6 side:top-0 side:max-h-dvh",
          segment ? "hidden lg:flex" : "flex",
        )}
      >
        <div className="flex flex-col gap-1 lg:px-1">
          <Link
            href="/admin"
            className="-ml-1 inline-flex min-h-11 w-fit items-center gap-1 rounded-sm px-1 text-callout text-accent"
          >
            <Icon name="chevron-left" size={18} strokeWidth={2.25} />
            Locations
          </Link>
          {location ? (
            <>
              {/* h1 only where this column IS the page (narrow index); otherwise the section owns the h1. */}
              {!segment && <h1 className="text-large-title text-text-primary [overflow-wrap:anywhere] lg:hidden">{location.name}</h1>}
              <p
                className={cn(
                  "text-title-3 font-bold text-text-primary [overflow-wrap:anywhere]",
                  segment ? "" : "hidden lg:block",
                )}
              >
                {location.name}
              </p>
              <p className="flex flex-wrap items-center gap-2 text-footnote text-text-secondary">
                {location.isMock && <MockBadge />}
                <span>{timeZoneLabel(location.timeZone)}</span>
                {!location.active && <span className="font-semibold">Inactive</span>}
              </p>
            </>
          ) : (
            <Skeleton width={160} height={28} />
          )}
        </div>
        <GroupedList aria-label="Sections">
          {SECTIONS.map((s) => {
            const isCurrent = s.slug === current;
            return (
              <li
                key={s.slug}
                className="relative before:absolute before:left-[52px] before:right-0 before:top-0 before:h-px before:bg-separator before:content-[''] first:before:hidden"
              >
                <Link
                  href={`/admin/locations/${locationId}/${s.slug}`}
                  aria-current={segment === s.slug ? "page" : undefined}
                  className={cn(
                    "flex min-h-[var(--row-min)] items-center gap-3 px-4 text-body text-text-primary transition-colors duration-[var(--duration-fast)] hover:bg-[var(--group-hover)] focus-visible:-outline-offset-2",
                    // On wide screens the index shows Details, so mark it there too.
                    isCurrent && (segment ? "bg-accent-tint font-semibold" : "lg:bg-accent-tint lg:font-semibold"),
                  )}
                >
                  <Icon name={s.icon} size={20} className="text-accent" />
                  <span className="flex-1">{s.title}</span>
                  <Icon name="chevron-right" size={16} strokeWidth={2.25} className="text-label-3 lg:hidden" />
                </Link>
              </li>
            );
          })}
        </GroupedList>
        <p className="px-4 text-footnote text-text-secondary lg:px-2">Demo data · resets when the server restarts.</p>
      </nav>
      <div className={cn("min-w-0 flex-1", segment ? "block" : "hidden lg:block")}>{children}</div>
    </div>
  );
}
