"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import {
  Banner,
  Button,
  EmptyState,
  GroupedList,
  Icon,
  ListRow,
  Sheet,
  Skeleton,
  StatusPill,
  TextArea,
  TextField,
  roleClasses,
  useToast,
  type StatusKind,
} from "@/components/ui";
import {
  actions,
  formatDate,
  formatPhone,
  formatTime,
  guestName,
  isApiError,
  useCurrentLocation,
  useGuestProfile,
  useStaffSnapshot,
} from "@/lib/client";
import { ms } from "@/lib/domain/time";
import type { GuestProfile, ID, Location } from "@/lib/domain/types";
import { MAX_NOTE_LENGTH } from "@/lib/domain/validation";
import { cn } from "@/lib/ui";
import { TagPill } from "./GuestTags";
import { addTag, hasTag, removeTag, sortTags, tagDisplay, tagKind } from "./tags";

export interface GuestProfileSheetProps {
  guestId: string | null;
  open: boolean;
  onClose: () => void;
}

/** Guest profile (contact, tags, notes, stats, history across locations) in a sheet. */
export function GuestProfileSheet({ guestId, open, onClose }: GuestProfileSheetProps) {
  const profile = useGuestProfile(open ? guestId : null);
  const g = profile.data?.guest;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="md"
      title={g ? guestName(g) : "Guest profile"}
      description={g ? "Guest profile · shared across locations" : undefined}
    >
      {!guestId ? (
        <EmptyState compact icon="user" titleAs="p" title="No guest profile" body="This party has no saved guest yet." />
      ) : profile.data && profile.data.guest.id === guestId ? (
        <ProfileBody key={guestId} profile={profile.data} refresh={profile.refresh} />
      ) : profile.error ? (
        isApiError(profile.error, "NOT_FOUND") ? (
          <EmptyState compact icon="user" titleAs="p" title="We couldn't find that guest." />
        ) : (
          <Banner
            tone="error"
            title="Couldn't load this guest."
            action={
              <Button variant="plain" onClick={() => void profile.refresh()}>
                Try again
              </Button>
            }
          >
            {profile.error.message}
          </Banner>
        )
      ) : (
        <div className="flex flex-col gap-3" aria-busy="true">
          <span className="sr-only" role="status">
            Loading guest profile
          </span>
          <Skeleton width="60%" height={22} />
          <Skeleton shape="block" height={120} className="rounded-md" />
          <Skeleton shape="block" height={160} className="rounded-md" />
        </div>
      )}
    </Sheet>
  );
}

const PRESETS = ["VIP", "Regular"] as const;

function ProfileBody({ profile, refresh }: { profile: GuestProfile; refresh: () => Promise<void> }) {
  const g = profile.guest;
  const toast = useToast();
  const { locationId } = useCurrentLocation();
  const { data: snap } = useStaffSnapshot(locationId);

  // ----- tags (optimistic)
  const [pendingTags, setPendingTags] = useState<string[] | null>(null);
  const tags = sortTags(pendingTags ?? g.tags);
  const [tagDraft, setTagDraft] = useState("");
  const tagInputRef = useRef<HTMLInputElement>(null);
  const saveSeq = useRef(0);

  async function saveTags(next: string[], announce: string) {
    const seq = ++saveSeq.current;
    const before = pendingTags ?? g.tags;
    setPendingTags(next);
    try {
      await actions.guest.update(g.id, { tags: next });
      await refresh();
      if (seq === saveSeq.current) setPendingTags(null);
      toast.info(announce);
    } catch (e) {
      if (seq === saveSeq.current) setPendingTags(before === g.tags ? null : before);
      toast.error("Tags not saved", isApiError(e) ? e.message : "Try again.");
    }
  }

  function toggle(tag: string) {
    const cur = pendingTags ?? g.tags;
    if (hasTag(cur, tag)) void saveTags(removeTag(cur, tag), `Removed ${tagDisplay(tag).text}`);
    else void saveTags(addTag(cur, tag), `Added ${tagDisplay(tag).text}`);
  }

  function onAddTag(e: FormEvent) {
    e.preventDefault();
    const cur = pendingTags ?? g.tags;
    const next = addTag(cur, tagDraft);
    if (next.length === cur.length) {
      if (tagDraft.trim()) toast.info("That tag is already there.");
      return;
    }
    setTagDraft("");
    void saveTags(next, `Added ${tagDisplay(next[next.length - 1]).text}`);
  }

  // ----- notes
  const [notes, setNotes] = useState(g.notes);
  const [notesDirty, setNotesDirty] = useState(false);
  const [notesState, setNotesState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  useEffect(() => {
    // Keep in sync with other devices while the host is not editing.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirror server value when not dirty
    if (!notesDirty) setNotes(g.notes);
  }, [g.notes, notesDirty]);

  async function saveNotes() {
    setNotesState("saving");
    try {
      await actions.guest.update(g.id, { notes });
      await refresh();
      setNotesDirty(false);
      setNotesState("saved");
    } catch (e) {
      setNotesState("error");
      toast.error("Notes not saved", isApiError(e) ? e.message : "Your text is still here. Try again.");
    }
  }

  const notesId = useId();
  const tagsHeadingId = useId();

  return (
    <div className="flex flex-col gap-6">
      {/* Stats */}
      <dl className="grid grid-cols-3 gap-2" aria-label="Guest stats">
        <Stat label="Visits" value={String(g.visitCount)} />
        <Stat label="No-shows" value={String(g.noShowCount)} warn={g.noShowCount > 0} />
        <Stat label="Texts" value={g.smsConsent ? "OK" : "No"} />
      </dl>

      {/* Contact */}
      <GroupedList header="Contact">
        <ListRow
          title="Phone"
          trailing={
            g.phone ? (
              <a className="tabular text-accent underline-offset-2 hover:underline" href={`tel:${g.phone}`}>
                {formatPhone(g.phone)}
              </a>
            ) : (
              "None"
            )
          }
        />
        <ListRow
          title="Email"
          trailing={<span className="max-w-[14rem] truncate">{g.email || "None"}</span>}
        />
        <ListRow
          title="Text messages"
          trailing={g.smsConsent ? `Agreed${g.smsConsentAt ? ` ${formatDate(g.smsConsentAt, tz(snap?.locations, null))}` : ""}` : "Not agreed"}
        />
      </GroupedList>

      {/* Tags */}
      <section aria-labelledby={tagsHeadingId} className="flex flex-col gap-3">
        <h3 id={tagsHeadingId} className="px-4 text-footnote font-semibold text-text-secondary">
          Tags
        </h3>
        <div className="flex flex-wrap gap-2 px-1" aria-live="polite">
          {tags.length === 0 ? (
            <p className="px-3 text-subhead text-text-secondary">No tags yet.</p>
          ) : (
            tags.map((t) => {
              const d = tagDisplay(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => void saveTags(removeTag(pendingTags ?? g.tags, t), `Removed ${d.text}`)}
                  aria-label={`Remove tag ${d.text}`}
                  className="group inline-flex min-h-11 items-center rounded-full outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
                >
                  <TagPill d={d} className="h-8 max-w-[16rem] gap-1.5 px-3 text-footnote" />
                  <span className="-ml-1 inline-flex size-7 items-center justify-center rounded-full text-text-secondary group-hover:text-text-primary">
                    <Icon name="x" size={14} />
                  </span>
                </button>
              );
            })
          )}
        </div>
        <div className="flex flex-wrap gap-2 px-1" role="group" aria-label="Quick tags">
          {PRESETS.map((p) => {
            const on = hasTag(pendingTags ?? g.tags, p);
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(p)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-subhead font-semibold outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring",
                  on ? roleClasses[tagDisplay(p).role] : "bg-fill text-text-primary hover:bg-fill-hover",
                )}
              >
                <Icon name={on ? "check" : (tagDisplay(p).icon ?? "plus")} size={15} />
                {p}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              const draft = tagKind(tagDraft) === "allergy" ? tagDraft : `Allergy: ${tagDraft.trim()}`;
              flushSync(() => setTagDraft(draft));
              const el = tagInputRef.current;
              el?.focus();
              el?.setSelectionRange(draft.length, draft.length);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-fill px-4 text-subhead font-semibold text-text-primary outline-none hover:bg-fill-hover focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
          >
            <Icon name="leaf" size={15} />
            Allergy…
          </button>
        </div>
        <form onSubmit={onAddTag} className="flex items-end gap-2 px-1">
          <TextField
            ref={tagInputRef}
            label="Add a tag"
            hint="For allergies write the allergen, e.g. Allergy: peanuts"
            value={tagDraft}
            maxLength={40}
            onChange={(e) => setTagDraft(e.target.value)}
            fieldClassName="flex-1"
            autoComplete="off"
          />
          <div className="pb-[26px]">
            <Button type="submit" variant="tinted" disabled={!tagDraft.trim()}>
              Add
            </Button>
          </div>
        </form>
      </section>

      {/* Notes */}
      <section className="flex flex-col gap-2 px-1">
        <TextArea
          id={notesId}
          label="Guest notes · all visits"
          value={notes}
          maxLength={MAX_NOTE_LENGTH}
          rows={3}
          onChange={(e) => {
            setNotes(e.target.value);
            setNotesDirty(true);
            setNotesState("idle");
          }}
        />
        <div className="flex items-center justify-end gap-3">
          <span className="text-footnote text-text-secondary" role="status">
            {notesState === "saving"
              ? "Saving…"
              : notesState === "saved" && !notesDirty
                ? "Saved"
                : notesState === "error"
                  ? "Not saved"
                  : notesDirty
                    ? "Unsaved changes"
                    : ""}
          </span>
          <Button
            variant="tinted"
            onClick={() => void saveNotes()}
            loading={notesState === "saving"}
            disabled={!notesDirty || notes === g.notes}
          >
            Save notes
          </Button>
        </div>
      </section>

      <History profile={profile} locations={snap?.locations} />
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={cn("flex flex-col items-center rounded-[12px] px-2 py-3", warn ? roleClasses["alert-late"] : "bg-fill")}>
      <dt className={cn("order-2 text-footnote", warn ? "" : "text-text-secondary")}>{label}</dt>
      <dd className="tabular order-1 text-title-3 font-semibold">{value}</dd>
    </div>
  );
}

function tz(locations: Location[] | undefined, locationId: ID | null): string {
  const l = locations?.find((x) => x.id === locationId) ?? locations?.[0];
  return l?.timeZone ?? "America/New_York";
}

interface HistoryItem {
  key: string;
  at: number;
  title: string;
  subtitle: string;
  kind: StatusKind;
  label?: string;
}

function History({ profile, locations }: { profile: GuestProfile; locations: Location[] | undefined }) {
  const items: HistoryItem[] = [];
  for (const r of profile.reservations) {
    const z = tz(locations, r.locationId);
    items.push({
      key: r.id,
      at: ms(r.startsAt),
      title: `${formatDate(r.startsAt, z)} · ${formatTime(r.startsAt, z)}`,
      subtitle: [r.locationName, `party of ${r.partySize}`, r.tableLabel].filter(Boolean).join(" · "),
      kind: r.status,
    });
  }
  for (const v of profile.visits) {
    if (v.reservationId) continue; // shown through its reservation
    const z = tz(locations, v.locationId);
    items.push({
      key: v.id,
      at: ms(v.seatedAt),
      title: `${formatDate(v.seatedAt, z)} · ${formatTime(v.seatedAt, z)}`,
      subtitle: [v.locationName, v.waitlistEntryId ? "from the waitlist" : "walk-in", `party of ${v.partySize}`].join(" · "),
      kind: v.status === "seated" ? "seated" : "finished",
    });
  }
  for (const w of profile.waitlist) {
    const z = tz(locations, w.locationId);
    items.push({
      key: w.id,
      at: ms(w.joinedAt),
      title: `${formatDate(w.joinedAt, z)} · ${formatTime(w.joinedAt, z)}`,
      subtitle: [w.locationName, "waitlist", `party of ${w.partySize}`, `quoted ${w.quotedMinLow}–${w.quotedMinHigh} min`].join(" · "),
      kind: w.status,
    });
  }
  items.sort((a, b) => b.at - a.at);
  if (items.length === 0) {
    return (
      <GroupedList header="History">
        <ListRow title="No visits yet" subtitle="Reservations, walk-ins and waitlist visits show here." />
      </GroupedList>
    );
  }
  return (
    <GroupedList header={`History · ${items.length}`}>
      {items.slice(0, 30).map((i) => (
        <ListRow
          key={i.key}
          title={<span className="tabular">{i.title}</span>}
          subtitle={i.subtitle}
          trailing={<StatusPill kind={i.kind} size="sm" />}
        />
      ))}
    </GroupedList>
  );
}
