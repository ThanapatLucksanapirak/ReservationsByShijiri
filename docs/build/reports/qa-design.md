# qa-design report (visual design consistency)

Method: Playwright screenshots of 14 routes x widths 390/768/1024/1180/1440 (light) and book/host/admin/ops/r/w in dark. Scratch: /tmp/claude-0/s/577195061450/scratchpad/qa-design/ (files `<scheme>-<width>-<route>.png`, plus host-*.png, book-details-390.png, admin-scrolled.png).
Overall: system font, large titles, grouped lists, radii (10/12/16), light/dark parity, no horizontal scroll at any width, 404/unknown-link states all look consistent and calm. Console clean (only intended 404). Findings below.

Findings (ids match the structured return)
- qa-design-01 major: primary host row actions (Arrive / Seat 72x36, 60x36), Needs-you Arrived/Dismiss (81-84x36), Floor/Timeline toggle (88x40), clock chip (193x36) are under 44px at /host 1180x820. Also admin chips 36px, combination switches 51x31, phone link 16px tall on /r.
- qa-design-02 major: admin/ops sidebar bottom clock chip clipped at 1440x820 and 1180x820; document is 848px tall (100vh + 28px demo banner) so the admin shell scrolls by 28px. chip bottom=832 > 820.
- qa-design-03 minor: /host at 390 fallback has two stacked segmented controls (Floor/List then Floor/Timeline), tiles unreadable, "Dining Room" label collides with tile tops.
- qa-design-04 minor: /book date strip first chip is flush with the left screen edge (no 20px gutter) at 390.
- qa-design-05 minor: copy/hierarchy "Arrive" (row button) vs "Arrived" (detail panel, Needs-you card) for a not-yet-arrived guest; detail panel shows two filled buttons (Seat + Arrived) side by side with near-equal weight.
- qa-design-06 minor: Walk-in sheet "Larger party" stepper shows a stray en dash between - and + when no size is chosen.
- qa-design-07 minor: inconsistent card polarity: guest pages (/r, /w, /book) use grey cards on white; home/admin/ops use white cards on grey.
- qa-design-08 minor: home grouped list separators run full width under the icon; Apple inset separators should start at the text edge. Section label x offset (248) differs from card edge (232).
- qa-design-09 minor: /ops two-column headers misaligned (Demo clock heading y=172 vs Alerts y=184); bell sits floating at right of Alerts.
- qa-design-10 minor: host floor tiles truncate P1/P2 detail ("over - Walk...", "from 8:00 - ...") at 1024-1440; toolbar summary truncates "31 covers to..." at 1180 with a Reservation button label.
- qa-design-11 minor: timeline P2 block reads "Held - Held for owner's guests" (redundant); now-line crosses bar labels (5:30 Clark).
- qa-design-12 minor: /design gallery brand-accent swatch renders white, token unreadable.
- qa-design-13 minor: admin at 1180 shows three columns (rail + section nav + content); content only ~620px and the floor canvas leaves dead white space; table list rows are edge-to-edge rather than an inset group.
- qa-design-14 minor: accent is indigo #3B4BC8 (periwinkle in dark), not system blue #007AFF per task text; consistent with DESIGN.md which is binding, flagging only for owner confirmation.
- Reduced motion: one prefers-reduced-motion rule found in CSS; not exercised deeper.

Requests: none for others; fixes belong to web/src components (host rows, admin shell height, host fallback layout).
