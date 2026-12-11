# fix-fix-guest — guest booking + manage page QA fixes

Status: done. All 10 assigned findings fixed and checked with Playwright at 390x844 in light and dark mode. A booking done with the keyboard only works from start to finish.

## Per finding

| Finding | Outcome | What changed |
|---|---|---|
| usability-02 (major) + glitches-04 (UI) | fixed | New pure `features/booking/timing.ts` `guestTiming()`: upcoming / late / passed. "Late" lasts until `holdUntil` (platform field, read as optional), or until `endsAt` when that field is missing. The server's `canModify=false` also counts as started, so a client clock that has not caught up cannot show "upcoming". Late: "Running late, Mason?", "We're holding your table until 5:50 PM. Call us at … if you need longer.", and a 50px Call button. Passed: only after the hold ends. Late and passed hide the status pill, the free-cancel line, Add to calendar, Change and Cancel. A guest cancel the server rejects (INVALID_TRANSITION, already started) shows a plain message in the dialog and refreshes the page, which then reads "Running late". |
| stress-04 | fixed | ReserveStep: a Reserve tap while the card shows "Saving card…" is queued, not dropped. The Reserve button shows a busy spinner with "Saving card…", then submits once the card is saved. If the policy box is not ticked, that error comes first. Double tap still sends exactly 1 POST (measured). |
| glitches-05 | fixed | BookFlow checks a time from the URL against availability once, when the page mounts. While it checks, the details and reserve steps show a skeleton. If the time is not offered, the guest goes to the time step with `time` removed from the URL and a warning banner: "That time is no longer available. Please choose another." The banner clears when a time is picked. Times picked on the page are not checked again, so the "just taken" sheet still appears only for a real race at submit. |
| stress-07 / design-04 | fixed | Root cause: `snap-start` with no scroll-padding snapped the strip to x=0. Added `scroll-px-5` next to the existing `px-5`. The first chip is now at x=20. |
| usability-07 | fixed | The first chip reads "Today" (and is announced as "Today, Friday, December 11"). The heading is now "Choose a date and time" (also STEP_HEADINGS and the Back label). The sell-out note matches the count: "1 time left today", "A few times remain on Saturday" (`sellOutNote`). When 1–3 times are left, a "Next available: <day>" button appears. It looks one open day ahead, and uses that day's alternatives if that day is full. A fully booked day also gets the button on its alternatives card. Time chips have `scroll-margin-bottom` on phones, so a focused chip never sits under the sticky Continue bar. At the end of the page the bar is in normal flow and covers nothing (measured: last chip bottom 434, bar top 592). The "evening" wording is now "day"/"dates", so it also fits lunch. |
| usability-06 | fixed | New `TelLink` in parts.tsx: an inline-flex 44px box whose negative vertical margin keeps the line height unchanged. Measured with a hit test: every tel link on /r and on the confirmation page is 44px. The policy checkbox label row is 68px. The review-step Edit buttons (Button sm with an ::after expander) hit-test at 44px, so they are left as they are. |
| usability-13 | fixed | Confirmation h1: "You're all set, Ana." with "Saturday, December 12 at 5:30 PM" on a second line, as a span inside the h1. `confirmationHeadline()` is in text.ts and tested. |
| accessibility-07 (/r) | fixed | GroupedList has no `headingLevel` prop yet, so the feature code renders its own h2 through a new `GroupHeading` (same caption style) and passes an aria-label to the list. /r is now h1 > h2 "Your requests". The /book review step had the same skip (h1 > h3 > h2), now h1 > h2 ×4. |

Extra fix, same family as glitches-04: when the free-cancel window had already closed, the page still said "Free cancellation until <a past date>". It now says "Free cancellation ended …" (`freeCancelReminder(…, stillFree)`, tested). This affects /r and the confirmation page.

## Files touched (all inside my ownership)
- web/src/features/booking/ManageReservation.tsx, ReserveStep.tsx, BookFlow.tsx, WhenPicker.tsx, DateStrip.tsx, TimeChips.tsx, Confirmation.tsx, parts.tsx, text.ts, text.test.ts, url-state.ts, url-state.test.ts
- New: web/src/features/booking/timing.ts, timing.test.ts

## Verification
- `tsc --noEmit`: no errors in booking or app/book or app/r. At the time of the run, other errors came from fix-admin's in-progress `Group` component (src/features/admin/**).
- `eslint src/features/booking src/app/book src/app/r`: clean.
- `vitest run`: 31 files, 468 tests passed (4 new booking tests).
- Playwright at 390x844 (scripts: /tmp/claude-0/s/577195061450/scratchpad/fix-fix-guest/verify.cjs, flow.cjs, kbd.cjs):
  - /r/demo04394c9181 at 5:40 PM shows the late state; at 5:51 PM it shows the passed state with no pill, no free-cancel line and no Cancel.
  - A cancel confirmed after the start shows the plain message.
  - The glitches-05 deep link (details step, and the same link with step=reserve) goes back to the time step with the notice; a valid deep link still reaches Details.
  - stress-04: Reserve tapped 150ms after the test card shows the busy state, then completes with 1 POST, light and dark.
  - Keyboard only: date strip, arrows, time chip, Continue, details, policy, test card, Reserve, confirmation.
- Screenshots: same folder (r-late-light/dark.png, r-passed.png, deeplink.png, p3-bottom.png, queued-light.png, done-dark.png, book-dark.png).

## Requests for others
- **fix-admin (owns web/e2e/**):** `web/e2e/smoke.mjs:142` waits for `/Your table is set/i`. Change it to `/You're all set/i` (usability-13 changed the confirmation headline). The smoke e2e fails until this is updated.
- **fix-design-system:** once GroupedList has `headingLevel`, ReserveStep and ManageReservation can switch from `GroupHeading` back to `header` with `headingLevel={2}`. Not required.
- **fix-host:** `features/waitlist/GuestWaitlistStatus.tsx` has its own `telHref` and inline tel link. `TelLink` from `features/booking/parts.tsx` could be reused there for the 44px target.

## Known issues
- Inside the free-cancel window, the cancel dialog still offers "Cancel and accept the fee" after the server rejects a late cancel. Tapping it again shows the same plain message, and closing the dialog shows the late state.
