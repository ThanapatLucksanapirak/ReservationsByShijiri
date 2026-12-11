# qa-usability report (port 3130)

Scope: guest on phone 390x844 (book, details, reserve, manage, waitlist status), host on iPad 1180x820 / 1024x768 (seat, walk-in, waitlist, timeline, detail), owner on laptop 1440x900 (admin turn times, nav, guard). Screenshots: /tmp/claude-0/s/577195061450/scratchpad/qa-usability/ (h1.png, h2-seatmode.png, h3-walkin4.png, h4-wl.png, h5-timeline.png, h5-detail.png, v-h1024.png, v-h390.png, g1-book.png, g3.png, g5.png, g6-a.png, m2-1.png, a4-1.png).

What works well: guest flow is 4 taps to Details and 7 total to a confirmed booking; validation messages are specific; seating a here-guest is 2 taps (Seat, Seat at T3) with a clear explanatory bar; walk-in sheet explains shorter-stay options; cancel dialog states the fee; admin unsaved-changes guard works; no console errors beyond intended 404s; /host fits without page scroll.

Findings (ids in the structured result):
- 01 major: host row actions (Arrive/Seat/Notify/Dismiss/Arrived/Add) are 36px high, Floor/Timeline 40px, walk-in Close 36px. Below 44px on a touch tablet.
- 02 major: guest page for a party that is only 10 min late says "This reservation has passed" (/r/demo04394c9181), contradicting host (held until 5:50 no-show).
- 03 major: Seat-from-reservation toast has no Undo, though QA brief says toasts offer Undo.
- 04 minor: Needs-you card sits above every rail tab (~180px), clipping Waitlist/Upcoming to ~3-5 rows at 1180x820.
- 05 minor: at 1024 wide the "+ Reservation" button collapses to an unlabeled "+" next to "+ Walk-in".
- 06 minor: guest Edit buttons 36px, tel links 16px tall, policy checkbox input 22px.
- 07 minor: guest booking has no "Today" marker; party 3 tonight shows only 9:00 PM with copy "A few times remain" and no nudge to another date; heading "Plan your evening" over a Lunch list.
- 08 minor: waitlist quote shows "230–245 min" in minutes while elsewhere uses "2 h 19 min".
- 09 minor: detail panel shows both Seat and Arrived for a not-yet-arrived booking; Mark no-show / Cancel are small red text links.
- 10 minor: admin route is /booking (not /booking-rules as QA brief says); admin sidebar clock chip clipped at 900px height; duplicate range errors on turn times.
- 11 minor: truncated labels ("31 covers to...", "Held for ow...", timeline "k-in").
- 12 minor: after pressing key 4 in walk-in the focus ring stays on 2.
- 13 minor: confirmation headline "Your table is set for Sunday, Ana." reads oddly.
Requests: none for other owners beyond the above.
