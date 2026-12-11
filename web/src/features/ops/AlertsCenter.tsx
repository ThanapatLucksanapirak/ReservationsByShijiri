"use client";

import { useEffect, useState } from "react";
import { EmptyState, IconButton, Sheet } from "@/components/ui";
import { formatTime } from "@/lib/client";
import type { Alert } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";
import { AlertCard, SectionTitle, SeverityTile } from "./AlertCard";
import { ALERT_KIND_LABEL } from "./engine";
import { useAlerts } from "./useAlerts";

/** Alert ids already seen per location (module level: one announcement per alert per tab). */
const seenByLocation = new Map<string, Set<string>>();

/**
 * Watches the location's alerts. A NEW critical alert is announced to screen readers
 * (polite live region) and nothing else: no toast. Alerts live in Needs-you and the
 * bell; toasts only confirm the host's own actions (host-admin.md 5.3, A4/A5).
 */
function useAlertAnnouncer(locationId: string, alerts: Alert[] | undefined): string {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!alerts) return;
    const seen = seenByLocation.get(locationId);
    // Ids restart after "Reset demo data", so identify an alert by key + creation time.
    const idOf = (a: Alert) => `${a.key}@${a.createdAt}`;
    seenByLocation.set(locationId, new Set(alerts.map(idOf)));
    if (!seen) return; // first load: everything already there counts as seen
    const critical = alerts.filter((a) => !seen.has(idOf(a)) && a.status === "active" && a.severity === "critical");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived from a diff against the previous poll
    if (critical.length > 0) setMessage(critical.map((a) => a.title).join(" "));
  }, [alerts, locationId]);
  return message;
}

/** Bell (count = active warning / critical only) that opens the alerts sheet. */
export function AlertsCenter({ locationId }: { locationId: string }) {
  const { snap, now, needsYou, info, earlier } = useAlerts(locationId);
  const [open, setOpen] = useState(false);
  const announcement = useAlertAnnouncer(locationId, snap?.alerts);
  const count = needsYou.length;
  const hasCritical = needsYou.some((a) => a.severity === "critical");
  const tz = snap?.config.location.timeZone ?? "America/New_York";
  const label = count === 0 ? "Alerts, none need attention" : `Alerts, ${count} ${count === 1 ? "needs" : "need"} attention`;

  return (
    <>
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
      <span className="relative inline-flex shrink-0">
        <IconButton icon="bell" variant="gray" aria-label={label} aria-haspopup="dialog" onClick={() => setOpen(true)} />
        {count > 0 && (
          <span
            key={count}
            aria-hidden
            className={cn(
              "tabular pointer-events-none absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-caption font-semibold ring-2 ring-[var(--bg-grouped)] motion-safe:animate-pop-in",
              hasCritical ? "bg-danger-solid text-text-on-accent" : "bg-alert-late-bg text-alert-late-text",
            )}
          >
            {count}
          </span>
        )}
      </span>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Alerts"
        description={count === 0 ? "Nothing needs you right now." : `${count} ${count === 1 ? "needs" : "need"} you. Most urgent first.`}
        size="md"
      >
        {snap && (
          <div className="flex flex-col gap-5 pb-2">
            {needsYou.length === 0 && info.length === 0 && (
              <EmptyState compact icon="check-circle" title="Nothing needs you" body="Late arrivals, tables over their turn and waitlist parties show up here." titleAs="p" />
            )}
            {needsYou.length > 0 && (
              <section aria-labelledby="alerts-needs-you">
                <SectionTitle id="alerts-needs-you">Needs you</SectionTitle>
                <ul className="overflow-hidden rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">
                  {needsYou.map((a, i) => (
                    <li key={a.id} className={cn(i > 0 && "border-t border-separator")}>
                      <AlertCard alert={a} snap={snap} now={now} variant="row" />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {info.length > 0 && (
              <section aria-labelledby="alerts-info">
                <SectionTitle id="alerts-info">For your information</SectionTitle>
                <ul className="overflow-hidden rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">
                  {info.map((a, i) => (
                    <li key={a.id} className={cn(i > 0 && "border-t border-separator")}>
                      <AlertCard alert={a} snap={snap} now={now} variant="row" />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {earlier.length > 0 && <EarlierList alerts={earlier.slice(0, 20)} tz={tz} />}
          </div>
        )}
      </Sheet>
    </>
  );
}

export function EarlierList({ alerts, tz, title = "Earlier" }: { alerts: Alert[]; tz: string; title?: string }) {
  return (
    <section aria-labelledby={`alerts-earlier-${title}`}>
      <SectionTitle id={`alerts-earlier-${title}`}>{title}</SectionTitle>
      <ul className="overflow-hidden rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">
        {alerts.map((a, i) => (
          <li key={a.id} className={cn("flex items-start gap-3 px-4 py-2.5", i > 0 && "border-t border-separator")}>
            <span className="opacity-70">
              <SeverityTile alert={a} size={28} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-subhead text-text-primary [overflow-wrap:anywhere]">{a.title}</span>
              <span className="text-caption text-text-secondary">
                {ALERT_KIND_LABEL[a.kind]} · {a.status === "dismissed" ? "Dismissed" : a.status === "resolved" ? "Resolved" : "Active"}
                {a.resolvedAt && <span className="tabular"> {formatTime(a.resolvedAt, tz)}</span>}
                <span className="tabular"> · raised {formatTime(a.createdAt, tz)}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
