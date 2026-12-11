"use client";

import { useEffect, useState, type RefObject } from "react";
import { Banner, Button, Checkbox, Select, Switch, TextArea, TextField } from "@/components/ui";
import { OCCASIONS } from "@/lib/domain/validation";
import type { Occasion } from "@/lib/domain/types";
import {
  ALLERGIES,
  DETAILS_FIELD_IDS,
  KITCHEN_MAX,
  OCCASION_LABELS,
  PREFERENCES,
  firstInvalidField,
  prettifyPhone,
  validateDetails,
  type DetailsErrors,
  type DetailsField,
  type DetailsForm,
} from "./details";
import { ActionBar, StepHeader } from "./parts";

export const SMS_CONSENT_LABEL = "Text me about this reservation";
export const SMS_CONSENT_HELP =
  "Confirmation, a reminder and any changes. Msg & data rates may apply. Reply STOP to opt out.";

export function DetailsStep({
  headingRef,
  stepLabel,
  back,
  value,
  onChange,
  serverErrors,
  summary,
  onContinue,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  stepLabel: string | null;
  back: { label: string; onClick: () => void };
  value: DetailsForm;
  onChange: (next: DetailsForm) => void;
  serverErrors: DetailsErrors;
  summary: string;
  onContinue: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<DetailsErrors>(serverErrors);
  const [summaryCount, setSummaryCount] = useState(0);

  // Errors returned by the server (VALIDATION on Reserve) land here.
  useEffect(() => {
    const first = firstInvalidField(serverErrors);
    if (!first) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setErrors(serverErrors);
    setSubmitted(true);
    setSummaryCount(Object.keys(serverErrors).length);
    requestAnimationFrame(() => document.getElementById(DETAILS_FIELD_IDS[first])?.focus());
  }, [serverErrors]);

  const set = <K extends keyof DetailsForm>(key: K, v: DetailsForm[K]) => {
    const next = { ...value, [key]: v };
    onChange(next);
    if (submitted) setErrors(validateDetails(next)); // live after the first attempt
  };
  const toggleIn = (key: "allergies" | "preferences", item: string, on: boolean) => {
    const list = value[key].filter((x) => x !== item);
    set(key, on ? [...list, item] : list);
  };
  const err = (f: DetailsField) => errors[f];

  function submit() {
    const e = validateDetails(value);
    setSubmitted(true);
    setErrors(e);
    const first = firstInvalidField(e);
    if (first) {
      setSummaryCount(Object.keys(e).length);
      document.getElementById(DETAILS_FIELD_IDS[first])?.focus();
      return;
    }
    setSummaryCount(0);
    onContinue();
  }

  const errorCount = Object.keys(errors).length;

  return (
    <form
      noValidate
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <StepHeader
        ref={headingRef}
        stepLabel={stepLabel}
        back={back}
        title="Your details"
        intro="So we can prepare for your visit."
      />

      {summaryCount > 0 && errorCount > 0 ? (
        <Banner tone="error" title={`Please check ${errorCount === 1 ? "1 detail" : `${errorCount} details`} below.`}>
          <ul className="mt-1 flex flex-col">
            {(Object.keys(errors) as DetailsField[]).map((f) => (
              <li key={f}>
                <a
                  href={`#${DETAILS_FIELD_IDS[f]}`}
                  className="inline-flex min-h-11 items-center underline underline-offset-2"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(DETAILS_FIELD_IDS[f])?.focus();
                  }}
                >
                  {errors[f]}
                </a>
              </li>
            ))}
          </ul>
        </Banner>
      ) : null}

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2.5 text-footnote font-semibold text-text-secondary">Contact</legend>
        <div className="grid gap-4 min-[400px]:grid-cols-2">
          <TextField
            id={DETAILS_FIELD_IDS.firstName}
            label="First name"
            required
            autoComplete="given-name"
            autoCapitalize="words"
            value={value.firstName}
            onChange={(e) => set("firstName", e.target.value)}
            error={err("firstName")}
          />
          <TextField
            id={DETAILS_FIELD_IDS.lastName}
            label="Last name"
            required
            autoComplete="family-name"
            autoCapitalize="words"
            value={value.lastName}
            onChange={(e) => set("lastName", e.target.value)}
            error={err("lastName")}
          />
        </div>
        <TextField
          id={DETAILS_FIELD_IDS.phone}
          label="Mobile number"
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={value.phone}
          onChange={(e) => set("phone", e.target.value)}
          onBlur={(e) => {
            const pretty = prettifyPhone(e.target.value);
            if (pretty !== e.target.value) set("phone", pretty);
          }}
          hint="For updates about this reservation."
          error={err("phone")}
        />
        <TextField
          id={DETAILS_FIELD_IDS.email}
          label="Email"
          required
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={value.email}
          onChange={(e) => set("email", e.target.value)}
          hint="We'll send your confirmation here."
          error={err("email")}
        />
        <div className="rounded-md bg-bg-inset px-4 py-1">
          <Switch
            checked={value.forSomeoneElse}
            onChange={(on) => set("forSomeoneElse", on)}
            label="I'm booking for someone else"
          />
        </div>
        {value.forSomeoneElse ? (
          <TextField
            id={DETAILS_FIELD_IDS.bookerName}
            label="Your name"
            required
            autoComplete="name"
            value={value.bookerName}
            onChange={(e) => set("bookerName", e.target.value)}
            hint="The reservation will be under the guest's name above. We'll note that you booked it."
            error={err("bookerName")}
          />
        ) : null}
      </fieldset>

      <Select
        id="bk-occasion"
        label="Occasion"
        optional
        value={value.occasion}
        onChange={(e) => set("occasion", e.target.value as Occasion)}
        options={OCCASIONS.map((o) => ({ value: o, label: OCCASION_LABELS[o] }))}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-footnote font-semibold text-text-secondary">
          Dietary needs &amp; allergies <span className="font-normal">(optional)</span>
        </legend>
        <p className="text-footnote text-text-secondary">
          Our kitchen will prepare around these. Tell us below if anyone in your party has a severe allergy.
        </p>
        <fieldset>
          <legend className="mb-1 text-subhead font-semibold text-text-primary">Allergies</legend>
          <div className="grid grid-cols-1 gap-x-4 rounded-md bg-bg-inset px-4 py-1 min-[360px]:grid-cols-2">
            {ALLERGIES.map((a) => (
              <Checkbox
                key={a}
                label={a}
                checked={value.allergies.includes(a)}
                onChange={(e) => toggleIn("allergies", a, e.target.checked)}
              />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-subhead font-semibold text-text-primary">Preferences</legend>
          <div className="grid grid-cols-1 gap-x-4 rounded-md bg-bg-inset px-4 py-1 min-[360px]:grid-cols-2">
            {PREFERENCES.map((p) => (
              <Checkbox
                key={p}
                label={p}
                checked={value.preferences.includes(p)}
                onChange={(e) => toggleIn("preferences", p, e.target.checked)}
              />
            ))}
          </div>
        </fieldset>
        <TextArea
          id={DETAILS_FIELD_IDS.kitchen}
          label="Details for the kitchen"
          optional
          rows={3}
          value={value.kitchen}
          onChange={(e) => set("kitchen", e.target.value)}
          placeholder="For example: one guest is allergic to shellfish, including broth."
          hint={
            value.kitchen.length >= 250 ? (
              <span className="tabular">
                {value.kitchen.length} of {KITCHEN_MAX} characters
              </span>
            ) : undefined
          }
          error={err("kitchen")}
        />
      </fieldset>

      <TextArea
        id={DETAILS_FIELD_IDS.notes}
        label="Notes for the restaurant"
        optional
        rows={3}
        value={value.notes}
        onChange={(e) => set("notes", e.target.value)}
        hint="Accessibility needs, seating requests or a surprise we can help with. We'll do our best with seating requests."
        error={err("notes")}
      />

      <fieldset>
        <legend className="mb-1 text-footnote font-semibold text-text-secondary">Messages</legend>
        <div className="rounded-md bg-bg-inset px-4 py-1">
          <Checkbox
            id="bk-sms"
            label={SMS_CONSENT_LABEL}
            description={SMS_CONSENT_HELP}
            checked={value.smsConsent}
            onChange={(e) => set("smsConsent", e.target.checked)}
          />
        </div>
      </fieldset>

      <ActionBar summary={summary}>
        <Button type="submit" size="lg" fullWidth>
          Continue
        </Button>
      </ActionBar>
    </form>
  );
}
