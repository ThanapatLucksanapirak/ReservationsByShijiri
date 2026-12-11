"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Badge,
  Banner,
  Button,
  Field,
  Icon,
  IconButton,
  MockBadge,
  SegmentedControl,
  Stepper,
  Switch,
  TextField,
} from "@/components/ui";
import { POLICY_CHECKBOX_LABEL, formatMoney, matchPaymentRule, policyText } from "@/lib/domain/payment";
import { formatLocalDateLong, formatWeekdays, isLocalDate } from "@/lib/domain/time";
import type { ID, Location, PaymentKind, PaymentRule } from "@/lib/domain/types";
import { cn } from "@/lib/ui/cn";
import { EditorCard, MoneyInput, NumberInput, OptionalNumberInput, SectionFrame, WeekdayChips } from "../parts";
import { fieldId, moveItem, newTempId, nextPolicyVersion, partyRangeText, selectPayments, wordingChanged } from "../model";
import { useConfigSection } from "../useConfigSection";

const KINDS: { value: PaymentKind; label: string }[] = [
  { value: "none", label: "None" },
  { value: "card_hold", label: "Card hold" },
  { value: "deposit", label: "Deposit" },
];

const KIND_HELP: Record<PaymentKind, string> = {
  none: "No card is needed for these bookings.",
  card_hold: "The card is saved, not charged. A fee is charged only for a late cancel or no-show, after a manager approves.",
  deposit: "Charged at booking and applied to the bill.",
};

function ruleSummary(r: PaymentRule): string {
  const parties = `parties of ${partyRangeText(r.minParty, r.maxParty)}`;
  const days = r.weekdays ? formatWeekdays(r.weekdays) : "Every day";
  if (r.kind === "none") return `No card · ${parties} · ${days}`;
  const money = Number.isFinite(r.amountPerGuestCents) ? formatMoney(r.amountPerGuestCents) : "$?";
  return r.kind === "deposit"
    ? `Deposit ${money} per guest · ${parties} · ${days} · ${r.cancelWindowHours} h refund window`
    : `Card hold ${money} per guest · ${parties} · ${days} · ${r.cancelWindowHours} h window`;
}

/** The guest-facing policy block, in the guest page's typography. */
function GuestPolicyPreview({ rule, location, partySize }: { rule: PaymentRule | null; location: Location; partySize: number }) {
  const text = policyText(rule, location);
  const total = rule && Number.isFinite(rule.amountPerGuestCents) ? rule.amountPerGuestCents * partySize : 0;
  return (
    <div className="flex flex-col gap-3">
      <div data-mode="guest" className="rounded-lg bg-bg-elevated p-5 shadow-elev-1">
        {text ? (
          <>
            <p className="flex flex-wrap items-center gap-2 text-title-3 text-text-primary">
              {rule?.kind === "deposit" ? "A deposit secures your table" : "We hold your table with a card"}
              <MockBadge />
            </p>
            <p className="mt-2 text-body text-text-primary" data-testid="policy-preview">
              {text}
            </p>
            <div className="mt-4 flex items-start gap-3 border-t border-separator pt-3" aria-hidden="true">
              <span className="mt-0.5 size-[22px] shrink-0 rounded-[6px] border-2 border-control-border" />
              <span className="text-callout text-text-primary">{POLICY_CHECKBOX_LABEL}</span>
            </div>
          </>
        ) : (
          <p className="text-body text-text-secondary" data-testid="policy-preview">
            No card needed. Guests book without a payment step.
          </p>
        )}
      </div>
      {rule && rule.kind !== "none" && (
        <p className="tabular px-1 text-callout text-text-primary">
          Party of {partySize}:{" "}
          {rule.kind === "deposit" ? (
            <>
              <b>{formatMoney(total)} deposit today</b>, applied to the bill.
            </>
          ) : (
            <>
              <b>{formatMoney(total)}</b> if they cancel late or don&apos;t show.
            </>
          )}
        </p>
      )}
    </div>
  );
}

export function PaymentsSection({ locationId }: { locationId: ID }) {
  const s = useConfigSection(locationId, "payments", selectPayments, { ordered: true });
  const { draft, base, setDraft, errors, config, snapshot } = s;
  const [selectedId, setSelectedId] = useState<ID | null>(null);
  const [testParty, setTestParty] = useState(4);
  const [testDate, setTestDate] = useState<string>("");
  const date = isLocalDate(testDate) ? testDate : (snapshot?.today ?? "");

  const update = useCallback(
    (id: ID, patch: Partial<PaymentRule>) => setDraft((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r))),
    [setDraft],
  );
  const ordered = useMemo(() => (draft ? draft.map((r, i) => ({ ...r, sortOrder: i + 1 })) : []), [draft]);
  const matched = date && ordered.length ? matchPaymentRule(ordered, testParty, date) : null;
  const matchedIndex = matched ? ordered.findIndex((r) => r.id === matched.id) : -1;
  const openId = selectedId && draft?.some((r) => r.id === selectedId) ? selectedId : (draft?.[0]?.id ?? null);

  return (
    <SectionFrame locationId={locationId} slug="payments" width="full" state={s} loading={!draft || !config} loadError={s.loadError}>
      {draft && config && (
        <div className="grid max-w-[1180px] gap-6 2xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-3">
            <Banner tone="mock" title="Mock - no real payments">
              Guests tap a test card; nothing is charged and no card numbers are ever collected in this demo.
            </Banner>
            <ol className="flex flex-col gap-3" aria-label="Payment rules, first match applies">
              {draft.map((r, i) => {
                const k = (f: keyof PaymentRule) => `paymentRules[${i}].${f}`;
                const open = r.id === openId;
                const ruleErrors = Object.keys(errors).filter((key) => key.startsWith(`paymentRules[${i}]`));
                const before = base?.find((b) => b.id === r.id);
                const versionChange = before && wordingChanged(before, r) ? `${before.policyVersion} → ${nextPolicyVersion(before.policyVersion)}` : null;
                const titleId = `pay-title-${r.id}`;
                return (
                  <li key={r.id}>
                    <EditorCard aria-labelledby={titleId} className={cn("flex flex-col gap-4", open && "outline-2 outline-solid outline-accent")}>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-footnote font-semibold text-text-secondary" aria-hidden="true">
                          {i + 1}
                        </span>
                        <h2 id={titleId} className="min-w-0 flex-1 text-headline text-text-primary [overflow-wrap:anywhere]">
                          <span className="sr-only">Rule {i + 1}, </span>
                          {r.name.trim() || "Untitled rule"}
                          {!r.active && (
                            <Badge className="ml-2 align-middle" tone="neutral">
                              Off
                            </Badge>
                          )}
                          {ruleErrors.length > 0 && !open && (
                            <Badge className="ml-2 align-middle" tone="red">
                              Needs fixing
                            </Badge>
                          )}
                        </h2>
                        <div className="flex items-center gap-1">
                          <IconButton icon="chevron-up" aria-label={`Move ${r.name || "rule"} up`} disabled={i === 0} onClick={() => setDraft((l) => moveItem(l, i, i - 1))} />
                          <IconButton icon="chevron-down" aria-label={`Move ${r.name || "rule"} down`} disabled={i === draft.length - 1} onClick={() => setDraft((l) => moveItem(l, i, i + 1))} />
                          <Switch aria-label={`${r.name || "Rule"} active`} checked={r.active} onChange={(v) => update(r.id, { active: v })} className="ml-1" />
                        </div>
                      </div>

                      {!open ? (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="tabular min-w-0 flex-1 text-subhead text-text-secondary">{ruleSummary(r)}</p>
                          <Button variant="plain" size="sm" onClick={() => setSelectedId(r.id)} aria-label={`Edit ${r.name || "rule"}`}>
                            Edit
                          </Button>
                        </div>
                      ) : (
                        <>
                          <TextField id={fieldId(k("name"))} label="Name" value={r.name} onChange={(e) => update(r.id, { name: e.target.value })} error={errors[k("name")]} />
                          <Field label="Type" htmlFor={fieldId(k("kind"))} error={errors[k("kind")]} hint={KIND_HELP[r.kind]}>
                            <SegmentedControl
                              id={fieldId(k("kind"))}
                              aria-label={`Type for ${r.name || "rule"}`}
                              options={KINDS}
                              value={r.kind}
                              onChange={(v) => update(r.id, { kind: v })}
                              fullWidth
                              className="max-w-[420px]"
                            />
                          </Field>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Party size from" htmlFor={fieldId(k("minParty"))} error={errors[k("minParty")]}>
                              <NumberInput id={fieldId(k("minParty"))} value={r.minParty} onChange={(v) => update(r.id, { minParty: v })} />
                            </Field>
                            <Field label="Party size to" optional htmlFor={fieldId(k("maxParty"))} error={errors[k("maxParty")]} hint="Leave blank for no upper limit.">
                              <OptionalNumberInput id={fieldId(k("maxParty"))} value={r.maxParty} onChange={(v) => update(r.id, { maxParty: v })} placeholder="No limit" />
                            </Field>
                          </div>
                          <Field label="Days" htmlFor={fieldId(k("weekdays"))} error={errors[k("weekdays")]}>
                            <div className="flex flex-col gap-2">
                              <Switch
                                label="Every day"
                                checked={r.weekdays === null}
                                onChange={(v) => update(r.id, { weekdays: v ? null : [5, 6] })}
                              />
                              {r.weekdays !== null && (
                                <WeekdayChips
                                  id={fieldId(k("weekdays"))}
                                  label={`Days for ${r.name || "rule"}`}
                                  value={r.weekdays}
                                  onChange={(days) => update(r.id, { weekdays: days })}
                                />
                              )}
                            </div>
                          </Field>
                          {r.kind !== "none" && (
                            <div className="grid gap-4 sm:grid-cols-2">
                              <Field
                                label={r.kind === "deposit" ? "Deposit per guest" : "Fee per guest"}
                                htmlFor={fieldId(k("amountPerGuestCents"))}
                                error={errors[k("amountPerGuestCents")]}
                              >
                                <MoneyInput id={fieldId(k("amountPerGuestCents"))} cents={r.amountPerGuestCents} onChange={(c) => update(r.id, { amountPerGuestCents: c })} />
                              </Field>
                              <Field
                                label={r.kind === "deposit" ? "Full refund until" : "Free cancellation until"}
                                htmlFor={fieldId(k("cancelWindowHours"))}
                                error={errors[k("cancelWindowHours")]}
                                hint="Hours before the reservation."
                              >
                                <NumberInput id={fieldId(k("cancelWindowHours"))} value={r.cancelWindowHours} onChange={(v) => update(r.id, { cancelWindowHours: v })} />
                              </Field>
                            </div>
                          )}
                          {r.kind === "card_hold" && r.amountPerGuestCents === 0 && (
                            <p className="text-footnote text-warning-text">A card hold needs a fee amount, or choose None.</p>
                          )}
                          <div className="rounded-sm bg-fill px-3 py-2.5">
                            <p className="text-footnote font-semibold text-text-secondary">Guests will read</p>
                            <p className="tabular mt-0.5 text-subhead text-text-primary" data-testid={`rule-wording-${i}`}>
                              {policyText(r, config.location) ?? "No card needed."}
                            </p>
                            {versionChange && (
                              <p className="mt-1.5 text-footnote text-warning-text">
                                Wording changed. Policy <b className="tabular">{versionChange}</b> when you save. Existing bookings keep the version they agreed to.
                              </p>
                            )}
                          </div>
                          <div className="flex justify-end">
                            <Button
                              variant="plainDestructive"
                              size="sm"
                              leading={<Icon name="trash" size={16} />}
                              onClick={() => setDraft((l) => l.filter((x) => x.id !== r.id))}
                            >
                              Delete rule
                            </Button>
                          </div>
                        </>
                      )}
                    </EditorCard>
                  </li>
                );
              })}
            </ol>
            <Button
              variant="tinted"
              leading={<Icon name="plus" size={18} />}
              onClick={() => {
                const id = newTempId("pay");
                setDraft((l) => [
                  ...l,
                  {
                    id,
                    locationId,
                    name: "New rule",
                    kind: "card_hold",
                    minParty: 1,
                    maxParty: null,
                    weekdays: null,
                    amountPerGuestCents: 2500,
                    cancelWindowHours: 24,
                    policyVersion: "policy-v1",
                    active: true,
                    sortOrder: l.length + 1,
                  },
                ]);
                setSelectedId(id);
              }}
            >
              Add rule
            </Button>
            <p className="px-4 text-footnote text-text-secondary">
              Rules are checked from the top. The first active rule whose party size and days match a booking applies; if none match, no card is
              needed.
            </p>
          </div>

          <aside aria-labelledby="pay-preview" className="flex flex-col gap-3 2xl:sticky 2xl:top-6 2xl:self-start">
            <h2 id="pay-preview" className="px-1 text-footnote font-semibold text-text-secondary">
              What guests see
            </h2>
            <div className="flex flex-wrap items-end gap-4 rounded-md bg-[var(--group-bg)] p-4 shadow-[var(--group-shadow)]">
              <div className="flex flex-col gap-1.5">
                <span className="text-subhead font-medium text-text-primary">Party size</span>
                <Stepper label="Party size" value={testParty} min={1} max={40} onChange={setTestParty} />
              </div>
              <TextField
                label="Date"
                type="date"
                value={date}
                onChange={(e) => setTestDate(e.target.value)}
                fieldClassName="min-w-[160px] flex-1"
                className="tabular"
              />
            </div>
            <p className="px-1 text-subhead text-text-secondary" role="status" data-testid="rule-match">
              {matched ? (
                <>
                  Rule {matchedIndex + 1} applies: <b className="text-text-primary">{matched.name}</b>
                  {date && <span className="tabular"> · {formatLocalDateLong(date)}</span>}
                </>
              ) : (
                <>No rule matches a party of {testParty} on this day: no card needed.</>
              )}
            </p>
            <GuestPolicyPreview rule={matched} location={config.location} partySize={testParty} />
            <p className="px-1 text-footnote text-text-secondary">This preview uses your unsaved edits. Fees are always charged only after a manager approves.</p>
          </aside>
        </div>
      )}
    </SectionFrame>
  );
}
