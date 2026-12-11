# QA triage (Boss)

Input: 60 findings from qa-usability, qa-stress, qa-accessibility, qa-glitches, qa-design. No blockers. 13 majors after de-duplication, all assigned. 5 fix batches with disjoint file ownership, run in parallel.

## Spot-checks in code

- **Touch targets (usability-01, accessibility-03, design-01):** partly a measurement artefact. `Button size="sm"` (web/src/components/ui/buttonClasses.ts) is 36px visually but already has a `::after` expander giving a 44px hit area. Real gaps: SegmentedControl (40px), Switch (51x31), admin chips, inline tel links, clock chip. Decision: host rush actions become visibly 44px (`md`); the rest get a 44px hit area.
- **No Undo on seat toast (usability-03):** the server `undo` action only handles arrived / cancelled / no_show (commands.ts ~959). Needs a platform change (undo for seated) plus the host toast.
- **"Passed" shown to late guest (usability-02):** confirmed at features/booking/ManageReservation.tsx:173 (`upcoming && !canModify && started`). The public view has no grace field; platform adds `holdUntil`.
- **No-show prompts stop (glitches-07, stress-02):** confirmed, rules.ts only raises new alerts while `now < endsAt` ("fresh"), and nothing closes the day.
- **allowShort ignores capacity (glitches-03):** confirmed pattern at commands.ts:791 and :1062; fix must check party size against seats separately from the "short" reason.
- **Contrast (accessibility-01):** DESIGN.md already restricts `--text-tertiary` to disabled/decorative/large text, so the token is being misused for captions. Fix at token level.
- **Idempotency replay (stress-05 = glitches-09):** confirmed at commands.ts:432, returns the stored booking with no payload comparison.
- **Guest PII across locations (glitches-08):** confirmed, queries.ts:49 returns `s.guests` unfiltered.
- **Accent colour (design-14):** #3B4BC8 indigo per DESIGN.md, not #007AFF. Left for the owner to decide.

## De-duplication

| Merged issue | Finding ids |
|---|---|
| Touch targets under 44px | usability-01, usability-06, accessibility-03, design-01 |
| Admin/ops shell 28px too tall, clock chip clipped | design-02, usability-10 (part) |
| Date strip first chip flush to edge | stress-07, design-04, usability-07 (part) |
| Idempotency key reuse | stress-05, glitches-09 |
| Stale records after long clock jump | stress-02, glitches-07 |
| Needs-you card crowds the rail | usability-04, glitches-11 |
| Truncated host labels | usability-11, design-10 |
| Arrive/Arrived and detail action hierarchy | usability-09, design-05 |
| Late/passed guest page | usability-02, glitches-04 |
| Wrong `booking-rules` slug in docs | usability-10 (part), glitches-13 |
| Phone /host double segmented control | design-03, usability-11 (part) |
| Seat Undo | usability-03, accessibility-04 |

## Cross-batch contracts (batches run in parallel)

1. **Seat Undo.** Platform makes `PATCH /api/reservations/:id {action:"undo"}` work for a seated reservation (end the visit, free the tables, status back to `arrived`). Host calls the existing `actions.reservation.undo(id)` from the seat toast. No client API change.
2. **Guest grace.** Platform adds optional `holdUntil` (ISO, startsAt + no-show grace) to the public reservation view. Guest reads it as optional and falls back to "status still booked/confirmed and now < endsAt".
3. **Waitlist quote cap.** Platform adds optional `capped: boolean` to the quote and clamps the minutes. Host/waitlist UI shows "Over 2 hours" style copy when `capped` is true or minutes exceed the cap, and must work without the field.
4. **Party too large.** Platform returns reason `party_too_large` (staff create, seat, walk-in). Host maps it to plain copy and hides "Book anyway"; unknown reasons keep a generic message.
5. **Shared UI.** Design-system makes SegmentedControl 44px and roving, Switch 44px hit area, GroupedList header level configurable (`headingLevel`, default stays h3). Feature batches may pass the prop only where it is optional.

## Batches

### 1. fix-platform (platform + domain)
Owns: web/src/lib/server/**, web/src/lib/domain/**, web/src/lib/client/**, web/src/app/api/**, web/src/features/ops/engine/**, web/src/features/ops/tick.ts, web/src/features/ops/tickTypes.ts
Findings: glitches-03, stress-02, glitches-07, stress-01, stress-03, stress-05, glitches-09, stress-06, glitches-08, glitches-10, glitches-04 (server), glitches-01 (server), glitches-06 (server copy), usability-03 (server), usability-02 (server field)

### 2. fix-host (host + waitlist + ops UI)
Owns: web/src/features/host/**, web/src/features/waitlist/**, web/src/features/ops/** except engine/, tick.ts, tickTypes.ts; web/src/features/guests/**, web/src/app/host/**, web/src/app/ops/**, web/src/app/w/**
Findings: usability-01, design-01, accessibility-03 (host part), usability-03, accessibility-02, usability-04, glitches-11, glitches-01, glitches-02, glitches-06, usability-05, usability-08, usability-09, design-05, usability-11, design-10, usability-12, design-03, design-06, design-11, design-09, accessibility-06, accessibility-08 (party-size picker), accessibility-05 (clock chip), glitches-12, stress-01 (UI)

### 3. fix-guest
Owns: web/src/features/booking/**, web/src/app/book/**, web/src/app/r/**
Findings: usability-02, glitches-04 (UI), usability-06, usability-07, stress-07, design-04, stress-04, glitches-05, usability-13, accessibility-07 (/r)

### 4. fix-admin
Owns: web/src/features/admin/**, web/src/app/admin/**, docs/build/QA_BRIEF.md, web/e2e/**
Findings: usability-10 (slug + duplicate error), glitches-13, accessibility-07 (/admin), accessibility-05 (weekday chips), accessibility-03 (admin chips), design-13 (list inset only)

### 5. fix-design-system
Owns: web/src/components/**, web/src/app/globals.css, web/src/app/layout.tsx, web/src/app/page.tsx, web/src/app/not-found.tsx, web/src/app/error.tsx, web/src/app/design/**, web/src/lib/ui/**, DESIGN.md
Findings: accessibility-01, accessibility-03 (shared controls), design-02, accessibility-04, accessibility-05 (table tiles, Directions link), accessibility-08 (SegmentedControl), accessibility-09, design-08, design-12

## Deferred

- **design-14** accent indigo vs system blue: owner decision. DESIGN.md chose indigo deliberately; a token swap needs a contrast re-check on every surface.
- **design-07** card polarity guest vs staff: deliberate per DESIGN.md (guest = white page, staff = grouped grey); changing it restyles every guest screen.
- **design-13 (cramped three-column admin at 1180)**: needs a shell breakpoint redesign; only the list inset is fixed now.
- **stress-03 (full pagination / per-day scoping of /api/state)**: only the cheap bound is done now (drop past days, cap outbox/audit). Proper per-day scoping belongs with the real database in Phase 2.
- **accessibility-05 remaining label-in-name nodes**: most are axe false positives where the label starts with the visible text; only the clock chip, weekday chips, tiles and Directions link are fixed.
- **design-03 phone /host tile readability**: /host is a tablet surface; only the double control and label overlap are fixed.
- **accessibility-07 on /w and /host heading order**: /w having only an h1 and /host h1 > h2 > h3 are valid.
