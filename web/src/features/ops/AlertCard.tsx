"use client";

import { useState, type ReactNode } from "react";
import { Button, Checkbox, ConfirmDialog, Icon, useToast, type IconName } from "@/components/ui";
import { actions, formatMoney, formatTime, isApiError, reservationById, tableLabel, useStaffRole, visitById } from "@/lib/client";
import type { Alert, AlertKind, ISODateTime, StaffSnapshot } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";
import { ALERT_KIND_LABEL, liveAlertText, readyTableFor, ruleHint, tableNeed, walkedAway } from "./engine";
import { runTick } from "./tick";

// ------------------------------------------------------------------ look

export const SEVERITY_META: Record<Alert["severity"], { word: string; tile: string; text: string }> = {
  info: { word: "Info", tile: "bg-accent-tint text-accent", text: "text-accent" },
  warning: { word: "Attention", tile: "bg-alert-late-bg text-alert-late-text", text: "text-alert-late-text" },
  critical: { word: "Urgent", tile: "bg-danger-bg text-danger-text", text: "text-danger-text" },
};

export const KIND_ICON: Record<AlertKind, IconName> = {
  late_arrival: "hourglass",
  no_show_prompt: "alert",
  over_turn: "clock",
  upcoming_conflict: "table",
  waitlist_no_response: "bell",
  hold_released: "lock",
  guest_waiting: "user",
  heads_up: "star",
  waitlist_fit: "table",
};

export function SeverityTile({ alert, size = 36 }: { alert: Pick<Alert, "severity" | "kind">; size?: number }) {
  return (
    <span
      aria-hidden
      className={cn("flex shrink-0 items-center justify-center rounded-[10px]", SEVERITY_META[alert.severity].tile)}
      style={{ width: size, height: size }}
    >
      <Icon name={KIND_ICON[alert.kind]} size={Math.round(size * 0.55)} strokeWidth={2} />
    </span>
  );
}

// ------------------------------------------------------------------ actions

function errorText(e: unknown): string {
  return isApiError(e) ? e.message : "Something went wrong. Please try again.";
}

interface ActionSpec {
  id: string;
  label: string;
  variant: "filled" | "tinted" | "gray" | "plain";
  run: () => Promise<void>;
}

/** The single action map for every alert kind (cards and the alerts sheet share it). */
function useAlertActions(
  alert: Alert,
  snap: StaffSnapshot,
  now: ISODateTime,
  openNoShow: () => void,
): { list: ActionSpec[]; note?: string } {
  const toast = useToast();
  const r = reservationById(snap, alert.reservationId);
  const v = visitById(snap, alert.visitId);
  const w = alert.waitlistEntryId ? snap.waitlist.find((x) => x.id === alert.waitlistEntryId) ?? null : null;
  const tz = snap.config.location.timeZone;
  const dismiss: ActionSpec = {
    id: "dismiss",
    label: "Dismiss",
    variant: "plain",
    run: async () => {
      await actions.alert.dismiss(alert.id);
      toast({ title: "Dismissed.", description: "It won't come back for this booking.", tone: "info", duration: 3000 });
    },
  };
  const arrive = (label: string): ActionSpec => ({
    id: "arrive",
    label,
    variant: "filled",
    run: async () => {
      if (!r) return;
      await actions.reservation.arrive(r.id);
      toast({
        title: `${guestLast(snap, r.guestId) ?? "Party"} marked arrived.`,
        tone: "success",
        action: { label: "Undo", kind: "undo", onClick: () => void actions.reservation.undo(r.id).catch(() => undefined) },
      });
    },
  });

  switch (alert.kind) {
    case "late_arrival":
      return { list: r ? [arrive("Arrived"), dismiss] : [dismiss] };
    case "no_show_prompt":
      return {
        list: r
          ? [
              { id: "noshow", label: "Mark no-show", variant: "tinted", run: async () => openNoShow() },
              arrive("Arrived"),
              { ...dismiss, id: "wait", label: "Keep waiting", variant: "plain" },
            ]
          : [dismiss],
      };
    case "over_turn":
      return {
        list: v && v.status === "seated"
          ? [
              {
                id: "clear",
                label: "Clear table",
                variant: "filled",
                run: async () => {
                  await actions.visit.finish(v.id);
                  toast({
                    title: `${tableLabel(snap, v.tableIds)} is clear.`,
                    tone: "success",
                    duration: 8000,
                    action: { label: "Undo", kind: "undo", onClick: () => void actions.visit.reopen(v.id).catch(() => undefined) },
                  });
                },
              },
              {
                id: "extend",
                label: "+15 min",
                variant: "tinted",
                run: async () => {
                  const next = await actions.visit.extend(v.id, 15);
                  toast({ title: `${tableLabel(snap, v.tableIds)} extended to ${formatTime(next.expectedEndAt, tz)}.`, tone: "success" });
                },
              },
            ]
          : [dismiss],
      };
    case "upcoming_conflict":
      return {
        list: [dismiss],
        note: alert.tableId ? `Clear ${tableLabel(snap, [alert.tableId])} or move the booking on the floor.` : undefined,
      };
    case "waitlist_no_response": {
      if (!w || !(w.status === "notified" || w.status === "waiting")) return { list: [dismiss] };
      // W8: past twice the reply window the likely truth is "they walked away": offer that first.
      const gone = walkedAway(snap, w, now);
      const remove: ActionSpec = {
        id: "remove",
        label: gone ? "Remove · walked away" : "Remove",
        variant: gone ? "filled" : "plain",
        run: async () => {
          await actions.waitlist.leave(w.id, "no_response");
          toast({
            title: `${w.name} removed from the waitlist.`,
            tone: "info",
            action: { label: "Undo", kind: "undo", onClick: () => void actions.waitlist.requeue(w.id).catch(() => undefined) },
          });
        },
      };
      const renotify: ActionSpec = {
        id: "renotify",
        label: "Notify again",
        variant: gone ? "gray" : "filled",
        run: async () => {
          // notify is allowed from "waiting" only: requeue first, then notify (a fresh reply window).
          if (w.status === "notified") await actions.waitlist.requeue(w.id);
          await actions.waitlist.notify(w.id);
          toast({ title: `${w.name} notified again.`, tone: "success" });
        },
      };
      return { list: gone ? [remove, renotify] : [renotify, remove] };
    }
    case "guest_waiting": {
      if (!r || r.status !== "arrived") return { list: [dismiss] };
      const ready = readyTableFor(snap, r, now);
      if (!ready) return { list: [dismiss], note: "Seat them from the floor when a table frees." };
      return {
        list: [
          {
            id: "seat",
            label: `Seat at ${ready.label}`,
            variant: "filled",
            run: async () => {
              await actions.reservation.seat(r.id, { tableIds: ready.tableIds });
              toast({
                title: `${guestLast(snap, r.guestId) ?? "Party"} seated at ${ready.label}.`,
                tone: "success",
                action: { label: "Undo", kind: "undo", onClick: () => void actions.reservation.undo(r.id).catch(() => undefined) },
              });
            },
          },
          dismiss,
        ],
      };
    }
    case "heads_up":
      return { list: [{ ...dismiss, id: "gotit", label: "Got it", variant: "gray" }] };
    case "waitlist_fit":
      return {
        list: w && w.status === "waiting"
          ? [
              {
                id: "notify",
                label: "Notify",
                variant: "filled",
                run: async () => {
                  await actions.waitlist.notify(w.id);
                  toast({ title: `${w.name} told their table is ready.`, tone: "success" });
                },
              },
              dismiss,
            ]
          : [dismiss],
      };
    default:
      return { list: [dismiss] };
  }
}

function guestLast(snap: StaffSnapshot, id: string | null): string | null {
  const g = id ? snap.guests.find((x) => x.id === id) : null;
  return g ? g.lastName || g.firstName : null;
}

// ------------------------------------------------------------------ card

export interface AlertCardProps {
  alert: Alert;
  snap: StaffSnapshot;
  now: ISODateTime;
  /** "card": compact Needs-you card. "row": inside the alerts sheet. "line": one-line summary (host rail). */
  variant?: "card" | "row" | "line";
  headingLevel?: "h3" | "h4";
  /** "line" only: open the full card (expand the stack). */
  onExpand?: () => void;
}

export function AlertCard({ alert, snap, now, variant = "card", headingLevel = "h3", onExpand }: AlertCardProps) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [noShowOpen, setNoShowOpen] = useState(false);
  const [chargeFee, setChargeFee] = useState(false);
  // A6: only a manager or owner sees the charge option; hosts are told who can.
  const { role } = useStaffRole();
  const canChargeRole = role !== "host";
  const r = reservationById(snap, alert.reservationId);
  const v = visitById(snap, alert.visitId);
  const need = alert.kind === "over_turn" && v ? tableNeed({ ...snap, now }, v, Date.parse(now)) : undefined;
  const text = liveAlertText(alert, snap, now, need);
  const { list, note } = useAlertActions(alert, snap, now, () => {
    setChargeFee(false);
    setNoShowOpen(true);
  });
  const meta = SEVERITY_META[alert.severity];
  const H = headingLevel;
  const active = alert.status === "active";

  const run = async (spec: ActionSpec) => {
    if (busy) return;
    setBusy(spec.id);
    try {
      await spec.run();
      void runTick({ fresh: true });
    } catch (e) {
      toast.error("That didn't work.", errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const markNoShow = async () => {
    if (!r) return;
    setBusy("noshow");
    try {
      const res = await actions.reservation.noShow(r.id, { chargeFee: canChargeRole && chargeFee });
      setNoShowOpen(false);
      toast({
        title: `${guestLast(snap, r.guestId) ?? "Party"} marked as a no-show.`,
        description: canChargeRole && chargeFee ? res.outcome?.message : "No fee charged.",
        tone: "info",
        action: { label: "Undo", kind: "undo", onClick: () => void actions.reservation.undo(r.id).catch(() => undefined) },
      });
      void runTick({ fresh: true });
    } catch (e) {
      toast.error("Couldn't mark the no-show.", errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const fee = r && (r.payment.kind === "card_hold" ? r.payment.status === "card_saved" : r.payment.kind === "deposit" && r.payment.status === "deposit_paid")
    ? r.payment
    : null;

  const noShowDialog = r ? (
    <ConfirmDialog
      open={noShowOpen}
      onClose={() => setNoShowOpen(false)}
      onConfirm={() => void markNoShow()}
      loading={busy === "noshow"}
      destructive
      title={`Mark ${guestLast(snap, r.guestId) ?? "this party"} as a no-show?`}
      description={`Party of ${r.partySize} at ${formatTime(r.startsAt, snap.config.location.timeZone)}. Their table is freed. You can undo this.`}
      confirmLabel={canChargeRole && chargeFee && fee ? `Mark no-show · charge ${formatMoney(fee.amountCents)}` : "Mark no-show"}
      cancelLabel="Not yet"
    >
      {fee && canChargeRole ? (
        <Checkbox
          label={`Charge the ${fee.kind === "deposit" ? "deposit" : "no-show fee"} (${formatMoney(fee.amountCents)})`}
          description="Off by default."
          checked={chargeFee}
          onChange={(e) => setChargeFee(e.target.checked)}
        />
      ) : fee ? (
        <p className="text-subhead text-text-secondary">A manager can charge the fee later.</p>
      ) : (
        <p className="text-subhead text-text-secondary">No card on file, so there is no fee.</p>
      )}
    </ConfirmDialog>
  ) : null;

  if (variant === "line") {
    // One line: severity, title (opens the full card), and the main action. Dismiss lives in the full card
    // unless it is the only action.
    const main = list.find((a) => a.id !== "dismiss" && a.id !== "wait") ?? list[0] ?? null;
    return (
      <article aria-label={`${meta.word}: ${text.title}`} className="flex min-h-11 items-center gap-2 py-0.5">
        <SeverityTile alert={alert} size={28} />
        <button
          type="button"
          onClick={onExpand}
          aria-label={`${text.title.replace(/\.$/, "")}. ${meta.word}, ${ALERT_KIND_LABEL[alert.kind]}. Show details`}
          className="flex min-h-11 min-w-0 flex-1 items-center rounded-[8px] text-left outline-none focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-focus-ring"
        >
          <span className="line-clamp-2 text-subhead font-semibold text-text-primary [overflow-wrap:anywhere]">{text.title}</span>
        </button>
        {active && main && (
          <Button
            size="md"
            variant={main.variant === "plain" ? "tinted" : main.variant}
            loading={busy === main.id}
            disabled={busy !== null && busy !== main.id}
            onClick={() => void run(main)}
            data-row-primary=""
            className="shrink-0"
          >
            {main.label}
          </Button>
        )}
        {noShowDialog}
      </article>
    );
  }

  return (
    <article
      aria-label={`${meta.word}: ${text.title}`}
      className={cn(
        "flex gap-3",
        variant === "card"
          ? "rounded-[14px] bg-bg-elevated p-3 shadow-elev-1 ring-1 ring-separator motion-safe:animate-pop-in"
          : "px-4 py-3",
      )}
    >
      <SeverityTile alert={alert} size={variant === "card" ? 32 : 36} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cn("flex items-center gap-1.5 text-caption font-semibold", active ? meta.text : "text-text-secondary")}>
          <span>{meta.word}</span>
          <span aria-hidden className="text-text-tertiary">·</span>
          <span className="text-text-secondary">{ALERT_KIND_LABEL[alert.kind]}</span>
        </p>
        <H className="text-headline text-text-primary [overflow-wrap:anywhere]">{text.title}</H>
        {text.body && <p className="text-subhead text-text-secondary [overflow-wrap:anywhere]">{text.body}</p>}
        {note && <p className="text-subhead text-text-secondary">{note}</p>}
        <p className="text-caption text-text-tertiary">{ruleHint(alert.kind, snap.config.bookingRules)}</p>
        {active && list.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-2">
            {list.map((a) => (
              <Button
                key={a.id}
                size="md"
                variant={a.variant}
                data-row-primary={a.id !== "dismiss" && a.id !== "wait" ? "" : undefined}
                loading={busy === a.id}
                disabled={busy !== null && busy !== a.id}
                onClick={() => void run(a)}
              >
                {a.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {noShowDialog}
    </article>
  );
}

export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="px-1 pb-1.5 text-footnote font-semibold text-text-secondary">
      {children}
    </h2>
  );
}
