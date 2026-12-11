# qa-glitches report (port 3133, Chromium only)

Scratch (screenshots, scripts): /tmp/claude-0/s/577195061450/scratchpad/qa-glitches/
No repo files were modified except this report and one BOSS_LOG line.

## Overall
The app is robust. Roughly 150 API probes (bad bodies, past dates, party 0/1/8/9/999999, last seating, off-grid minutes, double cancel,
idempotency replay, 120 parallel staff bookings, config PUT with invalid values, clock abuse) returned clean 4xx JSON and never a 500.
No overlapping table locks and no over-capacity single-table assignments after 120 parallel overbooking attempts. Console is clean
(only expected 404/409 resource lines), no hydration warnings on any route at 3 viewports and 3 time zones. Double-tap Reserve, double-tap
Arrive and double-tap Seat-now each produced exactly one write. Refresh/Back/Forward on /book keep state and never create a second booking.
Sheets trap focus and Esc returns focus to the opener. Admin "changed on another device" notice works. Guest manage page copes with a host cancel
while its Change sheet is open (409 -> cancelled page).

## Findings (id, severity, summary)
- qa-glitches-01 major: Staff reservation for 9+ guests is impossible and the error is misleading ("That time has just filled up" / "just been taken"; host sheet offers "Book anyway" only for pacing, which then fails with no_table).
- qa-glitches-02 major: Host floor on short viewports (1024x600, 1180x650, 1280x500) shrinks to a narrow centred block: tile text truncates ("T.", "6:0..."), "Dining Room"/"Patio" labels overlap tiles. Floor does not use available width.
- qa-glitches-03 major: Server does not enforce table capacity when allowShort is true (walk-in party of 8 on 2-top T1 = 201; reservation party of 5 on 4-top T7 = 200). UI blocks this, API does not.
- qa-glitches-04 minor: Guest can cancel a late/passed reservation (200, feePending false) via API, dodging the no-show fee; /r/<token> for a passed booking still says "Status: Confirmed" and "Free cancellation until Thursday, Dec 10".
- qa-glitches-05 minor: Deep link to a full slot (/book?...&date=2026-12-12&time=19:00&step=reserve) is accepted; user only learns at Reserve ("Someone booked 7:00 PM a moment ago", untrue: it was never open).
- qa-glitches-06 minor: Seat mode survives the reservation being cancelled/seated elsewhere; clicking "Seat at ..." shows dev text: `This reservation is cancelled, so it cannot be changed with "seat".`
- qa-glitches-07 minor: No-show prompts only exist for roughly the first 2 h after start; after a clock jump of 6 h, reservations 300+ min late stay "booked/confirmed" with no prompt and keep their table locks.
- qa-glitches-08 minor: GET /api/state?locationId=<new location> returns all 12 org guests (names, phones, emails) with zero reservations there; breaks "no data leak between locations" at the API level.
- qa-glitches-09 minor: Same idempotencyKey with a different body (party 4 vs 2) returns 200 with the ORIGINAL reservation silently.
- qa-glitches-10 minor: Slot inside the same-day cutoff gets "That is not a bookable time" instead of a cutoff explanation.
- qa-glitches-11 minor: Host Waitlist tab: Needs-you card + header leave ~3 rows visible at 1180x820 with 60+ entries; list is the primary content there.
- qa-glitches-12 minor: Waitlist quote wording "About 110 min to 2 hours"; guest waitlist hero wraps a 59-char name to 4 lines and clips ("...Wolfeschlegelsteinha"), no ellipsis/line break.
- qa-glitches-13 minor: /admin/locations/<unknown>/details returns HTTP 200 with no h1 (soft 404). QA_BRIEF lists section "booking-rules" but real slug is "booking" ("booking-rules" is a 404).

## Not bugs / verified OK
Party 0/negative/1.5/"3" rejected; party 9+ "call us"; last seating 9:00 PM bookable, 9:15 rejected; off-grid minutes rejected; past rejected;
notes 500-char limit enforced server-side (textarea has no maxlength so it only errors on Continue); XSS/emoji/RTL/<script> names rendered as text;
clock jumps across midnight/DST/+3 months render fine; Tokyo/Auckland/LA browser zones keep NY location time; no horizontal scroll at 320..2560 except the intentional date-strip scroller.

## Requests
- core-domain: reject partySize > table/combo max regardless of allowShort; reject/explain party > largest combo in staff create (distinct error code, not SLOT_TAKEN).
- feat-host: floor scaling for short heights; friendlier INVALID_TRANSITION copy and auto-exit of seat mode when target changes.
- feat-guest: validate deep-linked slot against availability before Details; past-booking manage state.
