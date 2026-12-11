# fix-fix-host report (host stand, waitlist, ops UI)

Status: done. Typecheck clean, `vitest run` 464/464, eslint clean on owned paths. Verified with Playwright on port 3121 (`.next-fixhost`, server stopped, dist dir removed).

## Per-finding outcome

| Finding | Outcome |
|---|---|
| usability-01, design-01, accessibility-03 (host part) | Fixed. Rail row actions (Arrived / Seat / Clear), waitlist Notify / Seat / Add, Needs-you actions and the detail panel actions are `size md`, so 44px tall (measured: Arrived 92x44, Seat 69x44, Notify 82x44, Dismiss 96x44, Needs-you Arrived 92x44). Row padding unchanged: the name line was already 44px, so the rail loses no rows. The demo clock link is now a 44px target with the 36px chip inside (193x44). The walk-in sheet Close is `components/ui/Sheet` (request below). |
| usability-03 (and accessibility-04 host half) | Fixed. The seat toast has Undo, which calls `actions.reservation.undo(id)`. Success: "Undone. Nguyen is waiting to be seated again." On rejection: a plain error toast ("Couldn't undo. X is still at T3."). Verified: res_3 goes back to `arrived`. Walk-in seat has no undo (no existing action), so it is left alone. |
| accessibility-02 | Fixed at the root with a new hook, `features/host/useFocusRescue.ts`, on the rail root. Rows carry `data-focus-row` (stable id) and their main action carries `data-row-primary`. When the focused control is removed, focus goes to the same row's new primary action, then to the neighbour row, then to the selected tab. A control that is only disabled while loading gets focus back when it is enabled again. Verified by keyboard: Arrived leads to "Seat Mason Clark", Notify to "Seat Harper", seating via the seat bar to the next row's action, and Dismiss of the last alert to the Upcoming tab. |
| glitches-01 (UI) | Fixed. `slotProblem()` in ReservationSheets maps `party_too_large`, or a party larger than any active table or combination (computed from config), to "No table or combination seats a party of 20. The largest is 12." with no "Book anyway". `no_table` reads honestly. Override is offered only for `pacing`. Unknown reasons show "That time is not available." |
| glitches-02 | Fixed. The floor fills the panel's width and height (`FloorView fill`). Its height is at least 380px and its width at most 2.5x its height. When the panel is shorter, the floor scrolls inside itself, with no page scroll at 1024x600 and 1280x500. Table names never truncate. The tile detail line drops the part after "·" before truncating the key fact. Area labels use a smaller caption in the label band, so they no longer overlap tiles. |
| stress-01 (UI), usability-08, glitches-12 | Fixed. There is one formatter, `formatQuote()` in waitlist/model.ts, used by the walk-in sheet, LiveQuoteLine, the waitlist rail rows and toasts, and /w. Times show as "h min" (never raw minutes above 60). Near-hour ranges collapse to "About 2 hours". A quote with `capped: true` (now sent by the platform), or one past 2 hours, shows "Over 2 hours. Ask the guest to call or check back." on staff surfaces and "More than 2 hours. We'll keep your place. Check back with the host any time." on /w. The +5/−5 adjusters are disabled on a capped live quote. /w h1 uses `overflow-wrap:anywhere`, and a 59-char name wraps fully at 390. |
| usability-04, glitches-11 | Fixed. Needs-you in the rail is now `NeedsYouStack compact`: a header with a count and an Expand / Collapse toggle, then one line per alert (title plus main action, 44px) for up to 2 alerts. It sits above the tabs (always visible) and has a polite live region announcement. Height went from about 180-270px to 82px. /ops keeps the full cards. |
| glitches-06 | Fixed. Seat and move mode now check their target on every poll (`staleSeatText`). If the target was cancelled, seated elsewhere or removed, seat mode exits with a plain toast: "Sofia's reservation was cancelled. Seat mode closed." INVALID_TRANSITION and NOT_FOUND on confirm get the same plain copy, not the raw server text. |
| usability-05 | Fixed. "+ Reservation" keeps its label at every width (the bare "+" is gone). |
| usability-09, design-05 | Fixed. One verb, "Arrived", everywhere (row, detail, Needs-you, and the no-show card's old "They're here"). aria-labels start with the visible text ("Arrived: Mason Clark"). In the detail panel the primary follows the state: not arrived means Arrived is filled and Seat is tinted; arrived means Seat is filled. Edit, Mark no-show and Cancel sit in a separate group below a hairline at 44px, with the destructive pair together and last. |
| usability-11, design-10 | Fixed. The header summary shortens by available space with a container query ("8 of 30 seats in use · 3 open · 31 covers tonight", then "8/30 seats · 3 open · 31 covers", then "8/30 seats · 3 open") and never uses an ellipsis. The tile detail line drops the detail first. Timeline block labels are sticky, so a block that starts under the table column still shows "3:35 Walk-in · 2". |
| usability-12, accessibility-08 (walk-in party size) | Fixed. The party-size radio group is a single Tab stop with roving tabindex. Arrows and Home/End move the selection, and keys 1-8 select and move focus. The Floor/Timeline control is left to the design-system batch. |
| design-06 | Fixed. The "Larger party, 9 to 12" stepper shows "9+" as its hint and has no stray dash. |
| design-11 | Fixed. A hold whose reason already starts with "Held" shows only the reason ("Held for owner's guests"). The now-line sits under the opaque blocks, so it never crosses a label (the hold fill is now opaque). |
| design-03 | Fixed. Below 1000px there is one three-way control (Floor / Timeline / List). The phone floor keeps a 600px minimum width and scrolls sideways inside its card, so tiles stay readable. |
| accessibility-06 | Fixed. Rail tabs use `min-w-0`, wrap with hyphenation, and have no horizontal overflow at 1024 with 200% root font (scrollWidth 1024). |
| design-09 | Fixed. All /ops column headings sit in a centred 44px row (Demo clock and Alerts both at y=163). The bell sits next to "Alerts". |
| accessibility-05 (clock chip) | Fixed. The accessible name is now "5:40 PM Demo time. Open demo tools". |

## Files touched
- web/src/features/host: HostDashboard.tsx, Rail.tsx, RailRows.tsx, Detail.tsx, HostHeader.tsx, FloorView.tsx, Timeline.tsx, timelineModel.ts, ReservationSheets.tsx, useFocusRescue.ts (new)
- web/src/features/waitlist: model.ts, model.test.ts, WaitlistForm.tsx, WaitlistPanel.tsx, WalkInButton.tsx, GuestWaitlistStatus.tsx
- web/src/features/ops: AlertCard.tsx (new `line` variant, md buttons, "Arrived"), NeedsYouStack.tsx (`compact`), DemoClockChip.tsx, OpsPage.tsx

## How to try
Reset the demo, then open /host at 1180x820. Tab to "Arrived" on Mason Clark and press Enter: focus lands on "Seat Mason Clark". Seat Sofia and use Undo in the toast. In "+ Reservation", enter party 20 and Book. On the Waitlist tab, open Walk-in and press 4 (then try the arrow keys). Then try /host at 1024x600 and 1280x500, and /w/<token>.

## Known issues / notes
- At 200% text the tiles' text overflows inside the tiles (no page overflow). Tiles are fixed-geometry by design.
- "The largest is N" comes from config `maxSeats` of active tables and combinations. If the server's engine refuses a size the config claims to seat, the host sees the honest `no_table` text instead.

## Requests for others
- fix-design-system: `components/ui/Sheet.tsx` close button is `IconButton size="sm"` (36px visible). Make it `size="md"` (44px) to finish usability-01 for the walk-in sheet Close.
- fix-design-system: SegmentedControl 44px and roving (Floor/Timeline and the new three-way phone control) is yours as planned.
