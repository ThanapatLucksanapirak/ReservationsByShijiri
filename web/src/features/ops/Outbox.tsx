"use client";

import Link from "next/link";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Badge, Banner, Button, EmptyState, Icon, SegmentedControl, Sheet, TextField } from "@/components/ui";
import { formatDate, formatPhone, formatTime } from "@/lib/client";
import { ms } from "@/lib/domain/time";
import type { OutboxKind, OutboxMessage, StaffSnapshot } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";

export const OUTBOX_KIND_LABEL: Record<OutboxKind, string> = {
  booking_confirmation: "Booking confirmation",
  booking_cancelled: "Booking cancelled",
  booking_updated: "Booking changed",
  reminder: "Reminder",
  waitlist_joined: "Joined the waitlist",
  waitlist_table_ready: "Table ready",
  waitlist_cancelled: "Removed from the waitlist",
  running_late_check: "Running late?",
  no_show_notice: "No-show notice",
};

type Filter = "all" | "sms" | "email";
const PAGE = 40;

function EnvelopeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="m4.5 7 7.5 6 7.5-6" />
    </svg>
  );
}

export function ChannelIcon({ channel, size = 20 }: { channel: OutboxMessage["channel"]; size?: number }) {
  return channel === "sms" ? <Icon name="message" size={size} /> : <EnvelopeIcon size={size} />;
}

const recipient = (m: OutboxMessage) => (m.channel === "sms" ? formatPhone(m.to) : m.to);

/**
 * Body text with the guest links made clickable. Texts carry absolute links
 * (https://…/r/<token>); in this demo they open the same path on this app.
 */
export function LinkedText({ text }: { text: string }): ReactNode {
  const parts = text.split(/((?:https?:\/\/[^\s/]+)?\/[rw]\/[A-Za-z0-9_-]+)/g);
  return parts.map((p, i) =>
    /^(?:https?:\/\/[^\s/]+)?\/[rw]\/[A-Za-z0-9_-]+$/.test(p) ? (
      <Link key={i} href={p.replace(/^https?:\/\/[^\s/]+/, "")} className="font-medium text-accent underline underline-offset-2 [overflow-wrap:anywhere]">
        {p}
      </Link>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

function StatusBadge({ m }: { m: OutboxMessage }) {
  return m.status === "mock_sent" ? (
    <Badge tone="green" size="sm" leading={<Icon name="check" size={12} />}>
      Sent
    </Badge>
  ) : (
    <Badge tone="neutral" size="sm" leading={<Icon name="x-circle" size={12} />}>
      Not sent: no consent
    </Badge>
  );
}

export function Outbox({ snap }: { snap: StaffSnapshot }) {
  const tz = snap.config.location.timeZone;
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);

  const all = useMemo(
    () => [...snap.outbox].sort((a, b) => ms(b.createdAt) - ms(a.createdAt) || b.id.localeCompare(a.id, undefined, { numeric: true })),
    [snap.outbox],
  );
  const q = query.trim().toLowerCase();
  const rows = all.filter((m) => {
    if (filter !== "all" && m.channel !== filter) return false;
    if (!q) return true;
    return [m.to, formatPhone(m.to), m.subject ?? "", m.body, OUTBOX_KIND_LABEL[m.kind]].some((s) => s.toLowerCase().includes(q));
  });
  const open = openId ? (snap.outbox.find((m) => m.id === openId) ?? null) : null;

  return (
    <section id="outbox" aria-labelledby="ops-outbox" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <h2 id="ops-outbox" className="text-title-3 text-text-primary">
          Outbox <span className="tabular text-subhead font-normal text-text-secondary">{all.length}</span>
        </h2>
      </div>
      <Banner tone="mock" title="Nothing is actually sent in this demo.">
        Every text and email the app would send lands here instead, so you can read exactly what a guest would get.
      </Banner>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl<Filter>
          aria-label="Channel"
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setLimit(PAGE);
          }}
          options={[
            { value: "all", label: "All" },
            { value: "sms", label: "SMS" },
            { value: "email", label: "Email" },
          ]}
        />
        <div className="min-w-[200px] flex-1">
          <TextField
            type="search"
            label="Search messages"
            hideLabel
            placeholder="Search by name, phone or text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            leading={<Icon name="search" size={16} />}
          />
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {rows.length} {rows.length === 1 ? "message" : "messages"}
      </p>
      {rows.length === 0 ? (
        <div className="rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">
          <EmptyState compact icon="message" title={q || filter !== "all" ? "No messages match" : "No messages yet"} body="Book, join the waitlist or notify a party to see messages here." titleAs="p" />
        </div>
      ) : (
        <ul aria-label="Messages, newest first" className="overflow-hidden rounded-md bg-[var(--group-bg)] shadow-[var(--group-shadow)]">
          {rows.slice(0, limit).map((m, i) => (
            <li key={m.id} className={cn(i > 0 && "border-t border-separator")}>
              <button
                type="button"
                onClick={() => setOpenId(m.id)}
                aria-label={`${m.channel === "sms" ? "SMS" : "Email"}: ${OUTBOX_KIND_LABEL[m.kind]} to ${recipient(m)}, ${m.status === "mock_sent" ? "sent" : "not sent, no consent"}, ${formatTime(m.createdAt, tz)}. Open preview`}
                className="flex min-h-[var(--row-min)] w-full items-start gap-3 px-4 py-2.5 text-left transition-colors duration-[var(--duration-fast)] hover:bg-[var(--group-hover)] focus-visible:-outline-offset-2"
              >
                <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[9px]", m.channel === "sms" ? "bg-status-available-bg text-status-available-text" : "bg-accent-tint text-accent")}>
                  <ChannelIcon channel={m.channel} size={18} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-headline text-text-primary">{OUTBOX_KIND_LABEL[m.kind]}</span>
                    <span className="tabular text-subhead text-text-secondary">{recipient(m)}</span>
                  </span>
                  <span className="line-clamp-1 text-subhead text-text-secondary">{m.subject ?? m.body}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="tabular text-footnote text-text-secondary">
                    {formatDate(m.createdAt, tz) === formatDate(snap.clock.now, tz) ? formatTime(m.createdAt, tz) : `${formatDate(m.createdAt, tz)}, ${formatTime(m.createdAt, tz)}`}
                  </span>
                  <StatusBadge m={m} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && (
        <Button variant="plain" onClick={() => setLimit((l) => l + PAGE)}>
          Show {Math.min(PAGE, rows.length - limit)} more
        </Button>
      )}

      <Sheet
        open={!!open}
        onClose={() => setOpenId(null)}
        title={open ? OUTBOX_KIND_LABEL[open.kind] : "Message"}
        description={open ? `${open.channel === "sms" ? "Text message" : "Email"} preview` : undefined}
        size="md"
      >
        {open && <MessagePreview m={open} tz={tz} locationName={snap.config.location.name} />}
      </Sheet>
    </section>
  );
}

function MessagePreview({ m, tz, locationName }: { m: OutboxMessage; tz: string; locationName: string }) {
  const when = `${formatDate(m.createdAt, tz)} at ${formatTime(m.createdAt, tz)}`;
  if (m.channel === "sms") {
    return (
      <div className="flex flex-col gap-4">
        <div className="mx-auto flex w-full max-w-[360px] flex-col gap-2 rounded-[28px] bg-bg-inset p-4 ring-1 ring-separator">
          <p className="text-center text-caption text-text-secondary">
            To <span className="tabular">{formatPhone(m.to)}</span>
          </p>
          <p className="tabular text-center text-caption text-text-tertiary">{when}</p>
          <div className="mr-8 self-start rounded-[18px] rounded-bl-[6px] bg-fill-strong px-3.5 py-2.5 text-callout text-text-primary [overflow-wrap:anywhere]">
            <LinkedText text={m.body} />
          </div>
        </div>
        <StatusLine m={m} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-md bg-bg-elevated ring-1 ring-separator">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-b border-separator px-4 py-3 text-subhead">
          <dt className="text-text-secondary">From</dt>
          <dd className="text-text-primary">{locationName}</dd>
          <dt className="text-text-secondary">To</dt>
          <dd className="text-text-primary [overflow-wrap:anywhere]">{m.to}</dd>
          <dt className="text-text-secondary">Date</dt>
          <dd className="tabular text-text-primary">{when}</dd>
          <dt className="text-text-secondary">Subject</dt>
          <dd className="font-semibold text-text-primary">{m.subject ?? "(no subject)"}</dd>
        </dl>
        <p className="whitespace-pre-wrap px-4 py-4 text-callout text-text-primary [overflow-wrap:anywhere]">
          <LinkedText text={m.body} />
        </p>
      </div>
      <StatusLine m={m} />
    </div>
  );
}

function StatusLine({ m }: { m: OutboxMessage }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-footnote text-text-secondary">
      <StatusBadge m={m} />
      {m.status === "mock_sent"
        ? "Recorded as sent. In the demo nothing leaves this computer."
        : "Not sent: the guest did not agree to texts."}
    </p>
  );
}
