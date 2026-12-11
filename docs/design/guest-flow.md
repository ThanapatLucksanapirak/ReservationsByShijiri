# Guest flow — design spec (binding for feat-guest and feat-waitlist guest pages)

Owner: design-guest · Status: **final for Phase 1** (copy is final unless Boss changes it) · Date: 2026-12-11
Routes: `/book` (booking flow), `/r/[token]` (manage / cancel), `/w/[token]` (waitlist status).
Reads with: `PRODUCT.md`, `docs/PLAN.md` §4A, `docs/FEATURES.md` A/B/F, `docs/build/BOSS_PLAN.md` §3–5, `DESIGN.md` + `docs/design/tokens.css` (design-system agent).

> **How to read this.** Section 1 is the brief. Section 2 is the flow map. Sections 3–5 are screen specs, one per screen, with every state and all copy. Section 6 is message templates. Section 7 is Do / Don't. Section 8 is feature ideas. Section 9 lists contract gaps for Boss.
> Copy in `code quotes` or quoted lines is final UI text. `{curly}` = variable. Square brackets `[like this]` = a component or role, not text.

---

## 1. Brief (shape output)

The owner could not be interviewed for this pass. Everything marked **(inferred)** comes from PRODUCT.md and the plan docs, not from the owner.

- **Job and audience.** A guest, usually on a phone, arrives from the restaurant's website to book a tasting-menu evening, often for an occasion, sometimes for someone else. Many are first-timers; some are older, some use a screen reader or large text, many book one-handed. Mode: **Operate** (complete a task), with the calm of a host greeting you at the door.
- **Outcome.** In under a minute they pick a time that is truly available, understand the card hold or deposit *before* any card appears, and leave knowing the table is theirs: a named, dated, calm confirmation with a way to change it.
- **Direction.** Apple-like restraint (owner, binding). One column, generous space, large legible type, one accent colour used only for the choice and the primary action. The *focal moment* is the confirmation line: "Your table is set for Friday, Aiko." Nothing else competes with it. **(inferred)** Warmth comes from words and the guest's name, not from decoration, imagery or animation.
- **Four steps, not seven.** Where → When → Details → Reserve (policy, card, review), then the confirmation. Date, party size and times share one screen, because on a phone each extra page costs trust. If there is only one location, *Where* is skipped and the step count shows 3.
- **Anti-goals.** No countdown timers or "only 2 left!" pressure. No account, no CAPTCHA, no verification code. No upsells, promotions or marketing in transactional messages. No card field before the policy is read. No invented photos, logos, menus or prices. Never offer a time we cannot honour.

### Design-token roles used in this doc (aligned with `DESIGN.md` / `docs/design/tokens.css`)
Colour is referenced **only by role**. Names below are the DESIGN.md tokens; if DESIGN.md changes a name, DESIGN.md wins and the meaning here stays.

| Role (token) | Used for in the guest flow |
|---|---|
| `--bg` | plain guest steps (When, Reserve, Confirmation) |
| `--bg-grouped` | steps built from grouped lists (Where, Details, manage page) |
| `--bg-elevated` / `--bg-elevated-2` | list groups, cards, sheets / rows inside them |
| `--fill` | unselected time-slot chips, date-strip items, Stepper buttons, mock banner |
| `--text-primary` | headings, body, values |
| `--text-secondary` | helper text, secondary lines, placeholders (AA on every surface) |
| `--text-tertiary` | disabled labels and decoration only, never information |
| `--separator` / `--separator-strong` | hairlines in lists / input borders |
| `--accent`, `--accent-tint`, `--text-on-accent` | selected chip / date, primary button; tinted buttons; text on accent (One Ink Rule: never status, never headings) |
| `--brand-accent`, `--font-brand-display`, `BrandMark` | brand layer: top-bar wordmark, the hairline under guest page titles, the occasion mark on confirmation |
| `--success` (+`-bg`, `-text`) | confirmation check, "Confirmed" pill, success toasts |
| `--warning` (+`-bg`, `-text`) | late-cancel warning banner, reconnecting notice |
| `--danger` (+`-bg`, `-text`) | field errors, error banners, destructive buttons |
| `--waitlist-waiting`, `--waitlist-notified` | waitlist pills ("Waiting", "Table ready") |
| `--status-seated` | "Seated" pill (manage + waitlist) |
| `--status-blocked` | neutral pills: "Cancelled", "Left", "Missed", "Completed" (guests are never shown red for their own past) |
| `--status-reserved-soon` | the 6px "Few left" dot on a chip (with the word) |
| `--focus-ring` | 2 px ring at 2 px offset on every interactive element |

Pill mapping (Three Signals Rule: colour + glyph + word): Confirmed = `success` + check; Waiting = `waitlist-waiting` + hourglass; Table ready = `waitlist-notified` + bell; Seated = `status-seated` + person; Cancelled / Left / Missed / Completed = `status-blocked` + x / arrow / clock / check.

Typography (DESIGN.md hierarchy): guest step headings = **Guest display** (34/40, 40/46 ≥ 768, brand face if supplied); confirmation headline = **Title 1** in `--font-brand-display`; policy text = **Body** (17, ≤ 65ch), never caption; helper text = **Footnote**; pills = **Caption**. Times, dates, prices, party sizes and waitlist positions use the `.tabular` utility.

Signature components from DESIGN.md used here: **Time-slot chip** (Step 2) and, optionally, the **Service line** as a non-interactive overview above the chips on Step 2 (`aria-hidden="true"`; the chips are the control).

---

## 2. Flow map

```
Website "Book" ─► /book
                   │
   (2+ locations)  ▼                        (1 location, or ?loc= in URL: skip)
             [1 Where] ──────────────────────────────┐
                   ▼                                  ▼
             [2 When]  party size · date · times  ◄───┘
               │  │  └─ party > online max ──► Large-party card (Call us)          → exit
               │  └─ date full ─► nearby days (alternatives) ─► pick ─┐
               ▼                                                       │
             [3 Details] name · mobile · email · occasion ·            │
                         dietary & allergies · notes · SMS consent  ◄──┘
               ▼
             [4 Reserve] summary · policy (none | card hold | deposit) ·
                         agreement · MOCK Square card · Reserve button
               │   └─ 409 SLOT_TAKEN ─► Sheet "That time was just taken" + nearby times ─► back to 4
               ▼
             [5 Confirmation] "Your table is set for {Day}, {Name}." · Add to calendar · Change or cancel
                                │
         SMS / email ───────────┤  (confirmation, reminder with confirm/cancel link, cancellation)
                                ▼
                        /r/[token]  Manage: details · change time/party · edit notes · cancel (fee warning)

Host adds walk-in / waitlist ─► SMS "You're on the waitlist" ─► /w/[token]
        position · range · "I'm on my way" · Leave ─► "Your table is ready" (notified) ─► seated / left
```

**URL and history.** Every step is reflected in the URL (`/book?loc={id}&party={n}&date={YYYY-MM-DD}&time={HH:mm}&step=details`) and pushed to history, so the browser Back button and the in-page Back link always go one step back without losing entries. Refresh restores the step. Form fields in Details persist in `sessionStorage` for the tab until booking completes.

**Step indicator.** Text only, `footnote`, `text-secondary`, above the heading: `Step 2 of 4` (or `of 3` when Where is skipped). No progress bar, no numbered circles. Screen readers get it as part of the page heading region (not a separate live announcement).

**Shell.** `GuestShell`: centred 560 px column; top bar = brand slot (`BrandMark`: logo if configured, else the live-text wordmark; never invent a logo) + location name under it once chosen; the mock ribbon `Demo — no real booking or payment` stays visible on every guest page in Phase 1.

---

## 3. Booking flow `/book`

### Global behaviour (all steps)

- **Layout, phone (390 px).** 20 px side margins. Heading block (step label, guest-display heading, one line of `callout` `text-secondary` intro) then content groups separated by 32 px. The primary action lives in a **sticky bottom action bar** (bar material `--bar-bg` with hairline top `--separator`, safe-area padding; opaque fallback per DESIGN.md) so it is always under the thumb. The bar holds one full-width filled `Button` (min height 50 px) and, when useful, a one-line summary above it in `subhead` (e.g. `Fri, Dec 12 · 7:30 PM · 2 guests`).
- **Tablet / desktop (≥ 768 px).** Same 560 px column centred on `bg-grouped`; the action bar becomes an inline button at the end of the content (no sticky bar); time chips go from 3 to 4 per row. Nothing is laid out side by side except the first/last name pair (≥ 400 px) and chips. Keep it one column; the restaurant is the content, not the chrome.
- **Back.** A plain `Button` `‹ Back` top-left (44×44 target, accessible name "Back to {previous step name}"). Not shown on step 1.
- **Focus on step change.** Move focus to the new step's `<h1>` (`tabindex="-1"`), scroll to top, and update `document.title` to `{Step heading} · Book · Shijiri`. This is how screen-reader users hear the step change; do not also fire a live region.
- **Loading.** Skeletons in the real shape of the content (chips, rows), never a full-page spinner. If loading exceeds 8 s show the error state.
- **Network error (any step).** `Banner` (danger) in place of the content: `We couldn't reach the restaurant just now.` + plain button `Try again`. Entries are kept.
- **Time zone.** All times are the restaurant's local time. If the device time zone differs from the location's, show once under the date strip in `footnote`: `Times are shown in {New York} time.`
- **Reduced motion.** Step transitions: 200 ms cross-fade + 8 px rise; under `prefers-reduced-motion`, instant.
- **Touch targets.** ≥ 44×44 px everywhere; chips are 48 px tall; 8 px minimum gap between adjacent targets.
- **Text scaling.** Layout must survive 200% text size and 320 px width: chips wrap to 2 per row, the action-bar summary wraps to two lines, nothing truncates times or amounts.

---

### Step 1 — Where (location picker)

**Purpose.** Choose which Shijiri. Skipped when only one active location exists or `?loc=` is in the URL (then the location name shows in the shell with no "change" link if it's the only one).

**Hierarchy.**
1. Step label · heading `Choose a location`
2. `GroupedList` of locations; one `ListRow` per location: title = location name (`headline`), subtitle = address line, second subtitle = today's hours summary (`Dinner 5–11 PM`), trailing chevron. No photos in Phase 1 (none on hand); reserve a 56 px leading image slot that collapses when no image exists.
3. Footer `footnote`: `Each location keeps its own book. Your details stay with Shijiri.` **(inferred; drop if owner prefers silence)**

**Components.** `GroupedList`, `ListRow` (as link), `Skeleton`, `Banner`, `MockBadge` on a mock location row (`Demo`).

**States.**
- Loading: 2 skeleton rows.
- Empty (no active locations): `EmptyState` title `Online booking is resting for now.` body `Please call us and we'll find you a table.` (no phone when none is known; else a `tel:` link per location).
- Error: global network error.
- Success: tap row → Step 2.

**Focus / SR.** Rows are links; accessible name = "{Name}, {address}, {hours}". Order: Back (none) → rows.

**Copy.** Heading `Choose a location`. Intro: none (the list is self-evident).

---

### Step 2 — When (party size, date, time)

**Purpose.** The heart of the flow: show only times we can truly honour for the whole tasting-menu turn.

**Hierarchy (phone).**
1. Step label · heading `Plan your evening` · intro `Choose your party and a time. Your table is yours for about {2 hours}.` (duration from the first slot's `durationMin`, formatted `2 hours`, `2½ hours`, `3 hours`, `4 hours`; updates with party size. Hide the second sentence until availability loads.)
2. **Party size**: row with label `Guests` and a `Stepper` (− value +). Default 2. Min = `minPartySize`. The + button goes one past `maxOnlinePartySize` and shows `{max+1}+` (e.g. `9+`), which switches to the large-party state.
3. **Date**: label `Date`, a horizontal **date strip** of the next 14 days (each item: weekday `footnote` `MON`, day number `title-3`, month shown on the 1st and on the first item). Selected = `--accent` fill, `--text-on-accent` text. Days the location is closed show `Closed` in `caption` `text-secondary` and are disabled (still focusable for SR with "closed"). Last item: `More dates` → `Sheet` with a month calendar (booking window = `bookingWindowDays`, earlier/later days disabled). Default date: today if any slot remains bookable today, else the next open day.
4. **Times**: label `Times` + selected date in words (`Friday, December 12`). Slots grouped by service period with a `subhead` group label (`Lunch`, `Dinner`). Chips in a 3-column grid (4 at ≥ 768), label `7:30 PM`. **Show only `available: true` slots.** Selected = `--accent` fill + `--text-on-accent` + `aria-checked`. Chip (see comp `docs/design/comps/guest-times.html`) shows `7:30` in headline tabular and `PM` in subhead (so older guests never guess AM/PM); accessible name `7:30 PM`. Tapping a chip selects it; it does not auto-advance (people mis-tap one-handed).
5. Sticky action bar: summary `Fri, Dec 12 · 7:30 PM · 2 guests` + Button `Continue`. Always enabled (never a silent disabled button). With no time chosen the summary reads `Choose a time to continue`; tapping Continue then scrolls to Times, focuses the time group and announces `Choose a time to continue.`

**Components.** `Stepper`, date strip (built from `SegmentedControl` semantics = radiogroup, horizontally scrollable, with scroll-snap), `Sheet` (calendar), slot chips (radiogroup of `Button`-sized radios; see comp), `Card` (large-party, sold-out), `EmptyState`, `Skeleton`, `Button`.

**States.**
- **Loading availability:** 6 chip skeletons under `Times`. Party/date stay interactive; a new request cancels the previous one (latest wins). Keep the previously selected time if it is still available after a party/date change; otherwise clear it and announce (see SR).
- **Available:** as above. If fewer than 4 slots remain, add `footnote` under the grid: `A few times remain for this evening.` (factual, no urgency colour).
- **Date fully booked (`slots` empty, `alternatives` non-empty):** `Card` in place of the grid:
  - Title `{Friday} is fully booked for {2}.` (`{2}` → `2 guests`; for 1 `1 guest`)
  - Body `These nearby evenings still have tables:`
  - For each alternative date (max 3): `subhead` date line (`Saturday, December 13`) + up to 4 chips of its slots. Tapping a chip sets date and time together and selects it.
  - Footer link (plain button): `See more dates` → calendar sheet.
  - **Later (flagged, not Phase 1):** `Notify me if a table opens` plain button. Do not render in Phase 1.
- **No availability anywhere in alternatives:** `EmptyState` title `We're fully booked for {2 guests} over the coming days.` body `Tables sometimes open up. Please call us at {phone} and we'll do our best.` + Button (tinted) `Call {Shijiri Demo}` (`tel:`).
- **Closed day selected (via calendar):** `EmptyState` title `We're closed on {Mondays}.` (or `on {December 25}` for one-off) body `Choose another evening.`
- **Today, past cutoff:** today's remaining slots are hidden by the API; if none remain, title `Tonight is fully booked online.` body `For a table tonight, please call us at {phone}.` + alternatives as above.
- **Large party (`callUs: true`):** hide Date and Times; show `Card`:
  - Title `For {9} or more, let's plan it together.`
  - Body `Larger tasting-menu parties need a little arranging. Call us and we'll take care of everything.`
  - Button (filled) `Call {phone}` (`tel:`), plain button `Change party size` (focuses the Stepper).
  - Phase 1 has no request form; a "Send a request" form is **later** (A17).
- **Error:** global network error, scoped to the Times area (party/date still usable).

**Focus order.** Back → heading → Guests stepper (− , value, +) → date strip (one tab stop; arrow keys move; Home/End) → More dates → time radiogroup (one tab stop; arrows move; Space selects) → alternatives (if any) → Continue.

**Screen reader.**
- Stepper: `role="group"` name `Guests`; buttons `Fewer guests` / `More guests`; value announced via `aria-live="polite"`: `2 guests`.
- Date strip items: `Friday, December 12` / `Monday, December 15, closed`.
- Chips: radio name `7:30 PM`. Group name `Dinner times, Friday, December 12`.
- After availability loads, one polite announcement: `{n} times available for {2 guests} on {Friday, December 12}.` / `{Friday} is fully booked. Nearby evenings shown.` / `For 9 or more guests, please call us.` If a previously chosen time was cleared: `7:30 PM is no longer available for 4 guests. Please choose another time.`
- Do not announce skeletons.

**Copy (final).** Heading `Plan your evening` · label `Guests` · label `Date` · `More dates` · label `Times` · Button `Continue` · calendar sheet title `Choose a date`, close button `Done`.

---

### Step 3 — Details

**Purpose.** Who is coming and how we can make the evening right. Minimal required fields; everything else optional and clearly marked.

**Hierarchy.**
1. Step label · heading `Your details` · intro `So we can prepare for your visit.`
2. **Contact** (`GroupedList`-style inset group of `TextField`s, persistent labels above fields, never placeholder-only):
   - `First name` (required, `autocomplete="given-name"`)
   - `Last name` (required, `autocomplete="family-name"`)
   - `Mobile number` (required, `type="tel"`, `inputmode="tel"`, `autocomplete="tel"`); helper `For updates about this reservation.`
   - `Email` (required, `type="email"`, `autocomplete="email"`); helper `We'll send your confirmation here.`
   - `Switch` `I'm booking for someone else` → reveals `Your name` (required when on) with helper `The reservation will be under the guest's name above. We'll note that you booked it.` Serialised into `notes` as `Booked by {name}.` **(inferred: useful for gifts and assistants; cheap)**
3. **Occasion** — `Select` labelled `Occasion` (optional): `None`, `Birthday`, `Anniversary`, `Date night`, `Business`, `Celebration`, `Something else`. Maps to `Occasion` enum (`date` = Date night, `other` = Something else).
4. **Dietary needs & allergies** — `fieldset` legend `Dietary needs & allergies` (optional), helper `Our kitchen will prepare around these. Tell us below if anyone in your party has a severe allergy.`
   - Sub-group `Allergies` (checkbox tiles, 2 columns): `Shellfish`, `Fish`, `Tree nuts`, `Peanuts`, `Dairy`, `Gluten`, `Egg`, `Soy`, `Sesame`.
   - Sub-group `Preferences`: `Vegetarian`, `Pescatarian`, `Vegan`, `No pork`, `No alcohol`.
   - `TextArea` `Details for the kitchen` (optional), placeholder example `For example: one guest is allergic to shellfish, including broth.` max 300 chars, counter shown from 250.
   - Serialise to the single `dietary` string: `Allergies: Shellfish, Tree nuts. Preferences: Vegetarian. Details: {text}` (omit empty parts). The host stand reads this; keep the order fixed.
5. **Anything else?** — `TextArea` `Notes for the restaurant` (optional), helper `Accessibility needs, seating requests or a surprise we can help with.` max 500. Note seating requests are not guaranteed: helper second line `We'll do our best with seating requests.`
6. **Messages** (separate consents, both **unchecked** by default):
   - `Checkbox` `Text me about this reservation` — helper `Confirmation, a reminder and any changes. Msg & data rates may apply. Reply STOP to opt out.`
   - `Checkbox` `Send me occasional news from Shijiri` — helper `Email only. Unsubscribe any time.` **Render only if the API accepts a `marketingConsent` field** (see §9). Never show a checkbox that does nothing.
7. Action bar: Button `Continue`.

**Components.** `TextField`, `TextArea`, `Select`, `Checkbox` (tile variant: whole tile is the label, 48 px min height, check icon on selection, not colour alone), `Switch`, `FormRow`/`Field` (label + hint + error via `aria-describedby`), `Button`.

**Validation (on Continue, then live per field after first error).**
- On Continue with errors: keep the guest on the page, show an error summary `Banner` (danger) at the top: `Please check {2} details below.` with links to each field; move focus to the summary. Each field shows its message under it in `danger-text` with an error icon.
- Messages:
  - First name empty: `Enter a first name.` · Last name empty: `Enter a last name.`
  - Mobile empty: `Enter a mobile number.` · invalid: `Enter a mobile number with area code, like (555) 010-0199.`
  - Email empty: `Enter an email address.` · invalid: `Enter an email address like name@example.com.`
  - Your name (when booking for someone else): `Enter your name.`
  - Over length: `Please keep this under {300} characters.`
- Format phone on blur `(555) 010-0199`; accept `+` international numbers without reformatting.
- Never clear a field on error. Never validate while the user is still typing the first time.

**Focus order.** Back → heading → First → Last → Mobile → Email → Booking-for-someone switch (→ Your name) → Occasion → Allergy tiles → Preference tiles → Details for the kitchen → Notes → SMS consent → (marketing) → Continue.

**Returning guest (later):** recognising a phone number and pre-filling is v1+; not in Phase 1.

---

### Step 4 — Reserve (review, policy & consent, MOCK card)

**Purpose.** State the policy plainly before any card appears, get an explicit unchecked agreement, collect the (mock) card, and book.

**Hierarchy.**
1. Step label · heading `Review and reserve`
2. **Summary `Card`** (the booking at a glance, each line a `ListRow` without chevron):
   - `{Friday, December 12}` / `{7:30 PM} · about {2 hours}`
   - `{2 guests}`
   - `{Shijiri Demo}` / `{123 Example Street, Demo City}`
   - `{Aiko Tanaka}` / `{(555) 010-0199} · {aiko@example.com}`
   - If any: `{Anniversary}` · `Allergies: Shellfish` (as entered)
   - Trailing plain button `Edit` in the card header → returns to the right step (`Edit time` → Step 2, `Edit details` → Step 3).
3. **Policy section** — heading `title-3` varies by rule kind (see wording below), body = the exact `policyText` from the availability API (so the text displayed is the text stored). Amounts and hours in `headline` weight inside the text, never `caption` size. Total for the party is stated, not just per guest.
4. **Agreement** — `Checkbox`, **unchecked by default**, required when a card hold or deposit applies.
5. **Card** (only for card hold / deposit) — see MOCK Square card below.
6. Action bar: primary Button (label by kind) + `footnote` under it for deposit: `You'll be charged {$120.00} now.`

**Policy & consent wording (final; core-domain should store this as `policyText` per version).** Variables: `{fee}` per guest, `{feeTotal}` for the party, `{hours}`, `{deposit}`, `{depositTotal}`.

*No payment rule (`kind: none`)* — heading `Cancellation`:
> `Plans change. If yours do, please cancel or change your reservation at least {24} hours ahead so we can offer the table to another guest.`
- No checkbox; no card. Button: `Reserve table`.

*Card hold (`hold-v1`)* — heading `Holding your table`:
> `To hold your table, we save your card securely with Square. You won't be charged today.`
> `If you cancel less than {24} hours before your reservation, or don't arrive, we will charge {$25} per guest ({$50} for 2 guests).`
> `You can change or cancel free of charge until {Thursday, December 11 at 7:30 PM}.`
- Checkbox: `I agree to the cancellation and no-show policy.`
- Button: `Reserve table`.

*Deposit (`deposit-v1`)* — heading `Your deposit`:
> `A deposit of {$20} per guest ({$120} for 6 guests) is charged today and applied to your bill.`
> `Cancel at least {48} hours ahead for a full refund. Later cancellations and no-shows forfeit the deposit.`
> `Full refund available until {Wednesday, December 10 at 7:30 PM}.`
- Checkbox: `I agree to the deposit and cancellation policy.`
- Button: `Pay {$120} and reserve`.

The free-until date is computed from `startsAt − cancelWindowHours` in the location's time zone. If that moment is already past (booking inside the window), replace the last line with: `This reservation is within {24} hours, so the policy applies from the moment you book.` (card hold) / `This reservation is within {48} hours, so the deposit is non-refundable.` (deposit).

**MOCK Square card (Phase 1; never a card-number input).**
- A `Card` titled `Card` with a small `MockBadge` `Test mode`, body `footnote`: `Demo: no real card is used and nothing is charged.`
- Before: Button (tinted, full width) `Use test card •••• 1111`. On tap: 600 ms loading state `Saving card…`, then the button is replaced by a `ListRow`: leading card icon, title `Test card •••• 1111`, subtitle `Saved with Square (test)`, trailing plain button `Remove`. A polite announcement: `Test card ending 1111 saved.`
- Production note (Phase 3, for later builders): this slot becomes Square's Web Payments SDK card iframe with its own label `Card details`; the surrounding copy and order stay the same.

**Enablement.** Primary button is enabled at all times (disabled buttons hide why). On tap, if something is missing, show inline errors and move focus to the first:
- Agreement unchecked: under the checkbox, `danger-text`: `Please agree to the policy to reserve.`
- No card: under the card block: `Add a card to hold your table.` (deposit: `Add a card to pay the deposit.`)

**Submitting.** Button shows spinner + `Reserving…` (deposit: `Paying and reserving…`), stays the same size, and ignores further taps. One `idempotencyKey` per attempt is generated when Step 4 mounts and reused on retry, so a double tap or retry never books twice.

**Errors.**
- **409 SLOT_TAKEN:** open `Sheet` titled `That time was just taken.` body `Someone booked {7:30 PM} a moment ago. These times are still open for {2 guests}:` + chips from returned alternatives (same day first). Choosing one updates the summary and closes the sheet with focus on the summary card; the guest must still tap Reserve (and the agreement stays checked). Secondary plain button `Choose another date` → Step 2. No blame, no apology essay.
- **400 VALIDATION:** return to the step owning the field with its message.
- **Network / 5xx:** `Banner` (danger) above the button: `We couldn't complete your reservation. Nothing was charged. Please try again.` Button label returns to normal. (In Phase 1 "nothing was charged" is literally true; in Phase 3 only show it when the server confirms.)

**Focus order.** Back → heading → summary Edit → policy text (static) → agreement checkbox → card button / row → primary Button.

**SR.** The policy section is a `region` labelled by its heading. The checkbox label is the full agreement sentence; `aria-describedby` points to the policy text. Errors announced via the field's `aria-describedby` and focus.

---

### Step 5 — Confirmation

**Purpose.** Certainty and calm. The guest should feel the evening is set, and know where to find it again.

**Hierarchy.**
1. A quiet `--success` check glyph (32 px, not a big animated badge).
2. Heading (Title 1, `--font-brand-display`): `Your table is set for {Friday}, {Aiko}.` If the date is today: `Your table is set for tonight, {Aiko}.` Tomorrow: `…for tomorrow, {Aiko}.` More than 6 days away: `…for {Friday, December 19}, {Aiko}.`
3. Line (`body`, `text-secondary`): `We look forward to welcoming you.` If an occasion was chosen: birthday `We look forward to celebrating with you.`; anniversary `We look forward to marking the occasion with you.` (others: default line).
4. **Details `Card`** (`ListRow`s): date and time; party; location + address (address as a link to maps: `https://maps.google.com/?q={address}` — opens new tab, name "Directions to {location}"); reference `Reservation {SHJ-4F7K}` (tabular, selectable); payment line: card hold `Card held with Square · Not charged` / deposit `Deposit paid · {$120} applied to your bill`.
5. Policy reminder (`footnote`): card hold `Free cancellation until {Thursday, December 11 at 7:30 PM}.` / deposit `Full refund until {Wednesday, December 10 at 7:30 PM}.` / none: omitted.
6. Actions: Button (filled) `Add to calendar` → `Sheet` titled `Add to calendar` with `ListRow`s `Apple Calendar or Outlook` (downloads `.ics`, restaurant time zone, title `Dinner at Shijiri · {Shijiri Demo}`, location = address, description includes the manage link) and `Google Calendar` (link). Button (tinted) `Change or cancel` → `/r/[token]`.
7. `footnote`: `We've sent the details to {aiko@example.com}{ and by text}.` (append ` and by text` only if SMS consent). Then `Questions? Call us at {(555) 010-0199}.` (tel link).

**Behaviour.** Replace history so Back from the confirmation does not resubmit or reopen Step 4 (navigate to `/r/[token]?new=1` *or* keep `/book/done?token=` — builder's choice, but Back must land on the website or `/book` fresh, never a filled form). Clear `sessionStorage`. Focus the heading on load. No confetti, no autoplay animation; a single 300 ms fade-in of the check under motion-allowed.

**States.** Loading (shouldn't occur; if the page is opened by token and loading: skeleton card). Error loading by token: same as manage page "not found".

---

## 4. Manage / cancel `/r/[token]`

**Purpose.** Without an account, see the reservation, change it, or cancel it, with the consequences stated before the decision.

**Hierarchy (upcoming).**
1. Heading: `Your reservation, {Aiko}` (guest display). Under it a `StatusPill`: `Confirmed` (`--success` + check) for `booked`/`confirmed`.
2. Details `Card` (same as confirmation) + reference code.
3. If opened from a reminder (`?from=reminder`) and status is `booked`: a `Card` with `We look forward to seeing you {tomorrow}.` and Button (filled) `I'll be there` → confirms (needs API, §9) → `Toast` `Thank you. See you {tomorrow}.` and the pill reads `Confirmed`. If the API is missing in Phase 1, omit this card entirely.
4. **Your requests** `GroupedList`: `Occasion` (value), `Dietary needs & allergies` (summary), `Notes` → each row opens a `Sheet` editor using the Step 3 components; Save button `Save changes`; success `Toast` `Your changes are saved.`
5. Actions `GroupedList`: `Change date, time or party size` (chevron) and, separated, `Cancel reservation` (`danger-text`, no chevron).
6. Policy reminder `footnote` (same line as confirmation) and `Questions? Call us at {phone}.`

**Change date, time or party size.** Opens a full-height `Sheet` (phone) / modal (≥ 768) titled `Change reservation` reusing Step 2 (Stepper, date strip, times) pre-set to the current values, with the current slot shown as selected and labelled `Current`. Button `Update reservation`. Rules:
- If the new party size would change the payment rule (e.g. hold → deposit at 6+): show inline `Card`: `For {6} or more guests, a deposit applies. Please call us at {phone} to change your party size.` and disable that combination. **(inferred; keeps money flows out of self-serve change in Phase 1)**
- Within the cancellation window, self-serve changes are off. Show `Changes within {24} hours are handled by phone. Please call us at {phone}.` and hide the change row.
- 409 SLOT_TAKEN: inline message above times `That time was just taken. Please choose another.` and refresh.
- Success: close sheet, `Toast` `Your reservation is now {Saturday, December 13 at 8:00 PM}.`, details card updates, focus to heading. A `booking_updated` message is sent.

**Cancel.** `ConfirmDialog` (not a separate page; protected focus is warranted here — money may be involved):
- Outside the window — title `Cancel your reservation?` body `{Friday, December 12 at 7:30 PM} · {2 guests}. There's no charge to cancel.` (deposit: `Your {$120} deposit will be refunded in full.`) Buttons: destructive `Cancel reservation`, plain `Keep reservation` (default focus on **Keep**).
- **Inside the window (late cancel)** — title `Cancel your reservation?` + `Banner` (warning, icon + text, not colour alone): card hold `It's less than {24} hours before your reservation, so a late-cancellation fee of {$50} ({$25} per guest) applies under the policy you agreed to.` / deposit `It's less than {48} hours before your reservation, so your {$120} deposit won't be refunded.` + `footnote` `If something has come up, please call us at {phone}. We'll do what we can.` **(inferred warmth; the fee still needs manager approval in the system, so this softer path is honest)** Buttons: destructive `Cancel and accept the fee` (deposit: `Cancel and forfeit the deposit`), plain `Keep reservation`.
- Submitting: `Cancelling…`. Success: page switches to the Cancelled state, `Toast` `Your reservation is cancelled.`, focus to heading.
- The cancel link in SMS/email only opens this page; the cancel happens on the button (link scanners must never cancel, FEATURES F5a).

**Other states.**
| State | Heading / pill | Body | Actions |
|---|---|---|---|
| Loading | skeleton heading + card | — | — |
| Cancelled | `Your reservation is cancelled` · pill `Cancelled` (`--status-blocked`) | `{Friday, December 12 at 7:30 PM} · {2 guests}. {No fee was charged. / Your deposit has been refunded. / A late-cancellation fee may apply, as agreed.}` then `We hope to welcome you another time.` | Button `Book another time` → `/book?loc=` |
| Arrived / seated (today) | `Enjoy your evening, {Aiko}` · pill `Seated` | `You're with us tonight.` | none |
| Finished | `Thank you for joining us, {Aiko}` · pill `Completed` | `We hope it was a lovely evening.` | Button `Book again` |
| No-show | `We missed you, {Aiko}` · pill `Missed` | `Your reservation for {date} was marked as missed. If this isn't right, please call us at {phone}.` | Call link |
| Past, any other | `This reservation has passed` | — | `Book again` |
| Not found / invalid token | `We couldn't find that reservation` | `The link may be incomplete or expired. Please check the link in your confirmation, or call us at {phone}.` (no phone if location unknown) | Button `Make a new reservation` |
| Network error | global banner | | `Try again` |

**Focus / SR.** Heading focused on load and after any state change. Toasts are `aria-live="polite"`. StatusPill text is real text ("Status: Confirmed"). Destructive button never first in tab order within the dialog.

---

## 5. Waitlist status `/w/[token]` (feat-waitlist)

**Purpose.** A guest who walked in (or was added by the host) can wander, have a drink nearby, and know exactly where they stand without asking the host. Honest ranges, no fake precision.

**Hierarchy (waiting).**
1. Location name (shell) · heading `You're on the waitlist, {Aiko}` · `StatusPill` `Waiting` (`--waitlist-waiting`).
2. **Position `Card`** (the focal element):
   - Big tabular numeral (~56 px, `--text-primary`) = `partiesAhead`, label below: `parties ahead of you` (1: `party ahead of you`). If 0: numeral hidden, text `You're next.` in `title-2`.
   - Estimate line (`title-3`): `About {20–30} min` (en dash in UI; when minLow = minHigh = 0: `Any moment now`).
   - `subhead` `text-secondary`: `Estimated seating around {7:40 PM}`.
   - `footnote`: `Updated {just now}` (relative, refreshes; becomes `Updated {2} min ago` if polling fails, plus `Reconnecting…`).
   - No progress bar or ring (it would imply precision we don't have).
3. Party line: `{Party of 2} · joined at {7:12 PM}`.
4. Helper `callout`: `We'll text you when your table is ready. Please be back within {10} minutes of our text.` (If no SMS consent / no phone: `Keep this page open. It will update when your table is ready.`)
5. Actions: Button (tinted) `I'm on my way` (only after notified, or always? → see below); plain destructive `Leave the waitlist`.

**"I'm on my way."** Shown only in the **notified** state (primary) — before that, it adds noise. Tap → `Toast` `Thanks. We'll let the host know.` and the button becomes a disabled-looking confirmation row `On your way · {7:48 PM}`. Needs API support (§9); if absent in Phase 1, hide it.

**States.**
| State | Heading · pill | Body | Actions |
|---|---|---|---|
| Loading | skeleton | | |
| Waiting | as above | | `Leave the waitlist` |
| Notified | `Your table is ready, {Aiko}` · pill `Table ready` (`--waitlist-notified`) | `Please come to the host stand within {10} minutes.` + `footnote` `Ready since {7:41 PM}` | Button (filled) `I'm on my way`, plain `Leave the waitlist` |
| Seated | `Enjoy your evening, {Aiko}` · pill `Seated` (`--status-seated`) | `You're seated. Thank you for waiting.` | none |
| Left (guest) | `You've left the waitlist` · pill `Left` (`--status-blocked`) | `Thank you for letting us know. We hope to see you another time.` | Button `Book a table` → `/book?loc=` |
| Left (no_response) | `We released your spot` · pill `Left` | `We couldn't reach you in time, so we gave the table to the next party. Please see the host if you're nearby.` | `Book a table` |
| Left (removed / walked_away) | `You're no longer on the waitlist` | `Please see the host if you think this is a mistake.` | `Book a table` |
| Not found | `We couldn't find that waitlist spot` | `The link may be incomplete or expired. Please see the host.` | — |
| Connection lost | keep last data; `footnote` `Reconnecting…` with `warning` icon; after 60 s `Banner` (warning) `We can't update right now. Your place in line is safe.` | | `Try again` |

**Leave.** `ConfirmDialog` title `Leave the waitlist?` body `Your place will go to the next party.` Buttons destructive `Leave waitlist`, plain `Stay on the list` (default focus). Success → Left state + `Toast` `You've left the waitlist.`

**Live updates & SR.** Poll every 5 s (`useWaitlistStatus`). A polite live region announces **only meaningful changes**: `{1} party ahead of you. About {10–20} min.` when `partiesAhead` or the range changes; and an **assertive** announcement once on transition to notified: `Your table is ready. Please come to the host stand within 10 minutes.` Never announce "Updated just now". Update `document.title` to `Table ready · Shijiri` on notified so it shows in the tab. Focus stays where it is during updates; on state change (notified/seated/left) move focus to the heading.

**Layout.** Phone-first single column; the position card sits above the fold on a 390×664 viewport with the actions reachable by thumb. ≥ 768: same column, centred. Works in landscape and at 200% text (numeral scales down to 44 px minimum before wrapping).

---

## 6. Messages (SMS + email)

Rules: transactional only, **no promotions, no review asks, no emoji**, GSM-7 characters only in SMS (straight apostrophes `'`, plain hyphen `-`, no en/em dashes, no curly quotes), each SMS ≤ 160 characters with a 30-character link budget, sender prefix `Shijiri:`. The first SMS to a number includes `Reply STOP to opt out.`; later ones may drop it if length requires (STOP is honoured regardless). Links are on the restaurant's own domain (F5b) and only open pages; they never act by themselves. Dates `Fri Dec 12`, times `7:30pm` in SMS; full forms in email. All times in location time zone.

**SMS templates**

1. **Booking confirmation** (`booking_confirmation`)
   `Shijiri: Your table for {2} is set for {Fri Dec 12} at {7:30pm}, {Aiko}. Change or cancel: {link} Reply STOP to opt out.`
2. **Reminder with confirm/cancel link** (`reminder`) — **timing: send at `cancelWindowHours + 4 h` before the reservation** (28 h for the 24 h card-hold policy, 52 h for the 48 h deposit policy), so the guest can still cancel free. If booked inside that window, skip it. **(inferred; addresses the #1 diner complaint about fees.)** Label it "the reminder"; the template name stays `reminder`.
   `Shijiri: We look forward to seeing you {tomorrow} at {7:30pm}, table for {2}. Please confirm or cancel: {link} Free cancellation until {Thu 7:30pm}.`
   (No-policy variant: drop the last sentence. Deposit variant: `Full refund until {Wed 7:30pm}.`)
3. **Waitlist joined** (`waitlist_joined`)
   `Shijiri: You're on the waitlist, {Aiko}. Party of {2}, about {20-30} min. See your place: {link} Reply 9 to leave. Reply STOP to opt out.`
4. **Table ready** (`waitlist_table_ready`)
   `Shijiri: Your table is ready, {Aiko}. Please come to the host stand within {10} min. Reply 1 if you're on your way, 9 to leave the list.`
5. **Cancellation** (`booking_cancelled`)
   `Shijiri: Your reservation for {Fri Dec 12} at {7:30pm} is cancelled. {No fee applies.} We hope to see you another time.`
   Fee variants for `{No fee applies.}`: `A late-cancellation fee may apply, as agreed.` / `Your deposit has been refunded.` / `Your deposit is non-refundable, as agreed.` If the **restaurant** cancelled (`cancelledBy: staff`): `Shijiri: We're sorry, we've had to cancel your reservation for {Fri Dec 12} at {7:30pm}. We'll call you shortly. {Deposit/hold line}` (and staff must call).
6. **Booking updated** (`booking_updated`)
   `Shijiri: Your reservation is now {Sat Dec 13} at {8:00pm}, table for {2}. Details: {link}`
7. **Waitlist left / cancelled** (`waitlist_cancelled`)
   `Shijiri: You've left the waitlist. Thank you for letting us know.`  (no_response variant: `Shijiri: We couldn't reach you, so we released your spot. Please see the host if you're nearby.`)

**Email templates** (plain, single column, restaurant name at top (brand wordmark text, `--brand-accent`), no images in Phase 1; footer with location address, phone and `This email is about your reservation.`). Transactional emails carry no marketing and no unsubscribe-for-marketing link.

- **Confirmation** — Subject `Your table is set for {Friday, December 12}` · Preheader `{7:30 PM} · {2 guests} · Shijiri {Demo}`
  Body:
  `{Aiko}, your table is set.`
  `{Friday, December 12} at {7:30 PM}`
  `{2 guests} · about {2 hours}`
  `{Shijiri Demo}, {123 Example Street, Demo City}`
  `Reservation {SHJ-4F7K}`
  [Button `Add to calendar`] (attach `.ics`) [Link `Add to Google Calendar`]
  `{Policy summary: the same final policy text, with the free-cancellation-until line.}`
  [Button `Change or cancel`]
  `If anything changes, or you'd like to tell us more before your visit, just reply to this email or call {(555) 010-0199}.`
  `We look forward to welcoming you.`
  `Shijiri`
- **Reminder** — Subject `See you {tomorrow}, {Aiko}` · Body: `We look forward to welcoming you {tomorrow, Friday, December 12} at {7:30 PM}, table for {2}.` + [Button `Confirm I'm coming`] [Link `Change or cancel`] + `Free cancellation until {Thursday, December 11 at 7:30 PM}.` + `Let us know about any dietary needs or allergies before you arrive, and our kitchen will prepare around them.` (show current dietary summary if present: `We have noted: {Allergies: Shellfish}.`)
- **Cancellation** — Subject `Your reservation is cancelled` · Body: `{Aiko}, your reservation for {Friday, December 12} at {7:30 PM} is cancelled.` + fee/refund line (as SMS) + `We hope to welcome you another time.` + [Button `Book a new time`]
- **Updated** — Subject `Your reservation is now {Saturday, December 13}` · Body: new details block + `.ics` + `Change or cancel` button.
- **Waitlist joined** (if email given) — Subject `You're on the waitlist at Shijiri` · Body: `About {20–30} minutes · {2} parties ahead.` + [Button `See your place`] + `We'll text you when your table is ready.`

---

## 7. Do / Don't for builders

**Do**
- Show the policy, with amounts **totalled for the party** and the free-cancel deadline as a real date/time, before the card block — and repeat it on confirmation, manage, reminder and email.
- Use the exact `policyText` returned by the API for display and for the stored consent; never re-word it in the client.
- Keep the agreement checkbox unchecked by default, and both message consents unchecked and separate.
- Show only times that are truly available; when a date is full, always offer a next step (nearby evenings, call).
- Put the primary action in a sticky bottom bar on phones; keep every target ≥ 44 px; let chips wrap at 200% text.
- Move focus to the `<h1>` on every step and state change; announce availability results and waitlist changes politely, "table ready" assertively, once.
- Use the guest's first name in the confirmation, manage and waitlist headings, and nowhere it would sound like a form letter (not in errors).
- Generate one idempotency key per Reserve attempt and reuse it on retry; ignore double taps.
- Format times in the location's time zone with tabular numerals; say `2 guests` / `1 guest` (proper plurals).
- Treat `Demo` / `Test mode` labels as required in Phase 1; they must never look like real payment.
- Use status colour **with** an icon and text (StatusPill), never colour alone.

**Don't**
- Don't add countdown timers, "only 2 tables left", flashing badges, or red urgency anywhere in the guest flow.
- Don't render a card-number input, ever. Phase 1 = test card button only.
- Don't auto-advance on chip tap or auto-submit any form.
- Don't disable the Reserve button to signal missing input; explain inline instead.
- Don't use placeholders as labels, `caption` size for policy text, or `text-tertiary` for anything a guest must read.
- Don't put marketing, review requests, upsells or emoji in SMS or transactional email.
- Don't let a link (SMS, email, preview bot) cancel or confirm by itself; links open a page with a button.
- Don't show a progress bar or ring for waitlist position; ranges and parties-ahead only.
- Don't invent photos, a logo, menus, prices or testimonials; leave the brand slots empty and labelled.
- Don't use "Submit", "OK", "Yes/No" — name the action (`Reserve table`, `Cancel reservation`, `Keep reservation`).
- Don't apologise at length or blame the guest in errors; state what happened and the next step.

---

## 8. Feature ideas for a better guest experience (prioritised)

| # | Idea | Why | Tag |
|---|---|---|---|
| 1 | Free-cancel-deadline stated as a date/time everywhere + reminder timed *before* the deadline | Turns fees from a surprise into a choice; fewer disputes and fewer no-shows | **MVP-now** |
| 2 | Policy total for the whole party ("$50 for 2 guests"), not only per guest | Prevents the "I didn't know" complaint | **MVP-now** |
| 3 | "Booking for someone else" switch | Gifts, assistants, families booking for parents | **MVP-now** |
| 4 | Structured allergies + kitchen note, shown back on confirmation and reminder ("We have noted: shellfish") | Fine-dining trust; reduces day-of surprises for the kitchen | **MVP-now** |
| 5 | Turn length stated ("your table is yours for about 2½ hours") | Sets expectations for a tasting menu; avoids awkward table-back requests | **MVP-now** |
| 6 | Confirm-attendance button from reminder (`I'll be there`) | Lets hosts trust the book; needs a public confirm endpoint | **MVP-now if API added**, else v1 |
| 7 | "I'm on my way" on waitlist page + reply 1 | Hosts hold the table with confidence | **MVP-now if API added**, else v1 |
| 8 | Notify me when a full evening opens (date + time window) | Turns sold-out into a lead; fills late cancellations | later (v1) |
| 9 | Large-party request form (date, party, contact, notes) with staff approval | Avoids forcing a phone call for 9+ | later (v1) |
| 10 | Remote waitlist self-join by QR / website, with snooze when kitchen is full | The Yelp half for guests not yet at the door | later (v1) |
| 11 | Returning-guest recognition by phone (pre-fill, "Welcome back") | Personal touch the voice asks for | later (v1) |
| 12 | "Running late" link on the manage page (extends grace once, tells host) | Common real-world need; avoids no-show marking | later (v1) |
| 13 | Seating areas as bookable choices (Dining room / Patio) when inventory allows | Ends "patio not guaranteed" confusion | later (v1) |
| 14 | Wallet pass (Apple/Google) for the reservation | Convenient day-of recall | later (v2) |
| 15 | Ticketed tasting events / prepaid experiences | Fits fine dining; needs payments | later (v2) |
| 16 | Multi-language booking page | Depends on clientele | later (v2) |

---

## 9. Contract gaps and decisions for Boss (builders must not invent these)

1. **Public confirm endpoint** — `POST /api/public/reservations/[token]/confirm` (status `booked → confirmed`, actor guest). Needed for the reminder's `I'll be there`. Without it, hide that card.
2. **Waitlist "on my way"** — `POST /api/public/waitlist/[token]/on-my-way` + `onMyWayAt` in `PublicWaitlistStatus` and on the host panel. Without it, hide the button (the SMS "Reply 1" is mock anyway).
3. **Marketing consent** — `marketingConsent: boolean` on the public reservation body + guest. Without it, do not render the marketing checkbox.
4. **Policy text source** — core-domain should store the §3 Step 4 wording as `policyText` for `hold-v1` / `deposit-v1` (and a `none` variant), with variables filled server-side including party total and free-until date in the location zone.
5. **`PublicWaitlistStatus.leftReason`** and `graceMin` (and `notifiedAt`) are needed for the Left/Notified copy variants; please include them.
6. **`PublicReservation`** should include `cancelWindowHours`, `freeCancelUntil`, `paymentRule.kind`, `amountPerGuestCents`, and `lateCancelFeeCents` so manage/cancel copy needs no client-side policy math beyond formatting.
7. Owner decisions (inferred here, confirm later): wording "we **will** charge" (PLAN) vs "may charge" (fee needs manager approval); reminder timing (`window + 4 h`); party-size change that crosses into a deposit rule goes to phone; email required.
