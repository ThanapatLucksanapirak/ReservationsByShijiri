# fix-fix-admin: report

Admin QA fixes (TRIAGE batch 4). Verified on port 3123 at 1180x820 and 1440x900, light and dark.

## Per finding

| Finding | Outcome |
|---|---|
| usability-10 / glitches-13 (slug) | **Fixed.** `/admin/locations/<id>/booking-rules` returns a 308 to `/booking` and keeps the query string. Aliases are in `SECTION_ALIASES` (features/admin/model.ts). QA_BRIEF now lists `booking` and mentions the redirect. Smoke step 7b covers it. |
| glitches-13 (soft 404) | **Fixed.** The `[id]` layout checks the in-memory store on the server and calls `notFound()`, so an unknown id gives HTTP 404. A new `app/admin/not-found.tsx` renders inside the staff shell with an h1. If the location disappears while the page is open (for example after a reset), the client empty state now uses an h1 as well. |
| usability-10 (duplicate error) | **Fixed at the source.** (1) Turn times: validateConfig's general message ("Turn times must start at a party of 1.") is dropped when a row message already describes the same coverage problem. This uses a new `refineErrors` option in useConfigSection. (2) The page-level ErrorSummary now lists only problems that have no inline message on screen, for example a table that isn't selected, a collapsed card, or a server key with no field. The check runs on the DOM: `[data-error-key~=key]` or a visible `#<fieldId>-error`. Inline messages are tagged with the keys they show. Deleting range 1 now shows one message, with "1 thing needs fixing · Show" in the save bar. `focusFirstError` falls back to group errors and then to the summary. |
| accessibility-07 (/admin) | **Fixed.** GroupedList has no `headingLevel` yet, so there is a local `Group` in features/admin/parts.tsx: the same look with an h2 caption. It is used on /admin, floor, turn-times, booking and staff. axe heading-order is clean on every admin page. |
| accessibility-05 (weekday chips) | **Fixed.** The aria-label is gone. Visible "Mon" plus sr-only ", Monday" gives the name "Mon, Monday". |
| accessibility-03 (admin) | **Already met / verified.** All admin chips are Button sm (::after expander) or IconButton sm. The weekday chips are min-h-11. The ErrorSummary links went from min-h-8 to min-h-11. The Switch and Segmented expanders from fix-design-system are now present. A scan of every admin section finds no control under 44px. |
| design-13 (cheap part) | **Done.** The floor lists (Tables, Areas, Combinations) are one inset column at 760px, the same reading width as the other sections, instead of running edge to edge. The inspector column is 288px below a 1152px container (320px above), so the canvas gets more of the width. Shell and sub-nav breakpoints are unchanged. |

## Files touched
- web/src/app/admin/locations/[id]/layout.tsx (server 404)
- web/src/app/admin/locations/[id]/[section]/page.tsx (alias redirect)
- web/src/app/admin/not-found.tsx (new)
- web/src/features/admin/model.ts (SECTION_ALIASES)
- web/src/features/admin/parts.tsx (ErrorSummary, WeekdayChips, new `Group`)
- web/src/features/admin/useConfigSection.ts (refineErrors, focus fallback)
- web/src/features/admin/EditorFrame.tsx (empty-state h1)
- web/src/features/admin/LocationsList.tsx and sections/{TurnTimes,Floor,Staff,BookingRules}Section.tsx
- docs/build/QA_BRIEF.md (slug)
- web/e2e/smoke.mjs: step 7b. Selectors also updated to the new guest copy ("You're all set") and host label ("Arrived: <name>"); both old and new are accepted.

## Verification
- tsc clean, eslint clean (admin/e2e), vitest 468/468.
- axe (wcag2a/aa/21aa + best-practice) on /admin, the index, all 7 sections and the unknown id, at 1180 and 1440, light and dark: only `region` remains. It comes from shell content outside landmarks (ribbon, sidebar clock, switcher label), and those are not my files.
- curl: booking-rules 308 to booking, booking 200, nope/details 404, nope 404, loc_demo/bogus 404.
- Playwright repro: turn-times with range 1 deleted, then Save, shows one message. With all ranges removed, Save focuses "Add at least one turn time.". Floor with a blank table name and the inspector closed shows a summary "1 thing needs fixing / Enter a table name."
- Smoke: 8 passed, 1 skipped. Step 5 waitlist UI is skipped because the host waitlist UI step fails; that is outside admin.

## Requests
- fix-design-system: add `headingLevel` to GroupedList. Once it exists, admin `Group` can become `<GroupedList headingLevel={2}>`.
- fix-design-system: axe `region` on every staff page (ribbon `.min-h-7`, sidebar `.side:inline` clock, switcher label sit outside landmarks). The clipped clock chip at 900px height is also yours.
- fix-host / waitlist owner: smoke step 5 cannot click the host Waitlist tab or "Add" flow (`tab /^Waitlist/` → tabpanel "Add" → "Add to waitlist" → "Notify <name>"). Tell me the new labels and I will update e2e.
