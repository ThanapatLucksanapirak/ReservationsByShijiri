# qa-stress report (port 3131, stress and concurrency)

Scripts and screenshots: /tmp/claude-0/s/577195061450/scratchpad/qa-stress/ (t1..t14.mjs, ui1..ui4.mjs, *.png)

## What held up (no action needed)
- 80 parallel public bookings for one slot: exactly the pacing cap (4) got 201, 76 got 409 SLOT_TAKEN with alternatives. Table assignments distinct, no overlaps.
- Same idempotency key x30 in parallel: one 201, 29 x 200, one reservation. UI double-click on Reserve sends 2 POSTs, creates 1 booking.
- Concurrent seat / walk-in on the same table: exactly one wins, rest 409 TABLE_UNAVAILABLE. Rapid arrive/seat/undo storms leave consistent state; no table with 2 active visits.
- Fuzz (bad JSON, 50 MB body, deep nesting, huge arrays, proto pollution, bad config values): always 4xx JSON, no 500s, server log clean.
- Reset during concurrent writes: fine. Open walk-in sheet keeps typed text (RTL + emoji) across polls, clock jump and reset.
- 16 browser tabs for 30 s: 383 API calls, max 123 ms, 0 console errors. /host with 431 reservations + 63 waitlist: no overflow at 1024/1180/1440, 1 long task per 20 s, heap flat. /api/state 304 works; idle tick does not bump version.
- DST (2027-03-14) booking times and end times correct in location time; midnight crossing in 5 min steps fine.

## Findings
See the structured output (ids qa-stress-01 ..). Summary:
1. Waitlist quote is absurd with a long list (63 ahead: "950-965 min", seat estimate next day 9:30 AM) and no cap or "call us".
2. Waitlist, arrived and booked statuses are never expired across midnight / multi-day clock jump (+3 days: 10 booked + 5 confirmed past reservations stay "booked", 3 waitlist entries stay waiting, seated stay seated, only 4 alerts).
3. /api/state grows without bound with reservation history: 773 KB JSON (66 KB gzip) at 431 reservations (all days, not only the viewed day), re-sent on every version bump to every tab.
4. Tapping Reserve within ~600 ms of the test-card tap does nothing visible beyond a card error while the card is "Saving".
5. Same idempotencyKey with a different payload returns 200 with the original booking (should be 409/422 conflict).
6. Minor API hygiene: role is not validated ("hacker" accepted); waitlist smsConsent:true with no phone accepted; malformed percent-encoded token returns Next HTML 400; 405 responses have empty non-JSON body.
7. Date chip strip on /book at 390 wide: first chip clipped at the left edge (screenshot pre.png).
