"use client";

import { Icon, roleClasses } from "@/components/ui";
import { guestById, useCurrentLocation, useStaffSnapshot } from "@/lib/client";
import { cn } from "@/lib/ui";
import { visibleTags, type TagDisplay } from "./tags";

/** One tag pill: glyph + text (never colour alone). `compact` uses the short text ("Shellfish"). */
export function TagPill({ d, className, compact }: { d: TagDisplay; className?: string; compact?: boolean }) {
  return (
    <span
      title={compact && d.short !== d.text ? d.text : undefined}
      className={cn(
        "inline-flex h-6 min-w-0 items-center gap-1 rounded-full px-2 text-caption font-semibold",
        compact ? "max-w-[7.5rem] shrink-0" : "max-w-[16rem] shrink-0",
        roleClasses[d.role],
        className,
      )}
    >
      {d.icon && <Icon name={d.icon} size={13} strokeWidth={2} className="shrink-0" />}
      {compact ? (
        <span className="truncate">
          {d.short}
          {d.srSuffix && <span className="sr-only">{d.srSuffix}</span>}
        </span>
      ) : (
        <span className="truncate">{d.text}</span>
      )}
    </span>
  );
}

/**
 * Compact tag pills for a guest (VIP, allergy, Regular, free text), from the shared
 * staff snapshot. Glyph + text, never colour alone. Renders nothing for an unknown
 * guest or a guest without tags.
 */
export function GuestTags({ guestId, max, omitAllergy }: { guestId: string; max?: number; /** Skip allergy tags when the caller already shows the allergy itself. */ omitAllergy?: boolean }) {
  const { locationId } = useCurrentLocation();
  const { data: snap } = useStaffSnapshot(locationId);
  const guest = snap ? guestById(snap, guestId) : null;
  if (!guest || guest.tags.length === 0) return null;
  const tags = omitAllergy ? guest.tags.filter((t) => !/^allergy/i.test(t.trim())) : guest.tags;
  const { shown, hidden } = visibleTags(tags, max);
  if (shown.length === 0 && hidden === 0) return null;
  return (
    <span className="inline-flex min-w-0 shrink-0 items-center gap-1" data-guest-tags={guestId}>
      {shown.map((d) => (
        <TagPill key={d.tag} d={d} compact />
      ))}
      {hidden > 0 && (
        <span
          className={cn("tabular inline-flex h-6 shrink-0 items-center rounded-full px-2 text-caption font-semibold", roleClasses.neutral)}
        >
          <span aria-hidden="true">+{hidden}</span>
          <span className="sr-only">{`${hidden} more ${hidden === 1 ? "tag" : "tags"}`}</span>
        </span>
      )}
    </span>
  );
}
