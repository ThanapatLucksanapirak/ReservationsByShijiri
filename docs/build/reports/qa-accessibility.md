# qa-accessibility report (WCAG 2.1 AA)

Method: axe-core 4.x (wcag2a/aa, 21a/aa + best-practice) on all 20 routes in light and dark; dynamic axe on host tabs, Timeline, Walk-in, Reservation, table detail, booking steps, errors, cancel dialog, add-location; keyboard-only guest booking (390x844) and host arrive/seat; focus order/trap/return; reflow 320px, 200% zoom and 200% root font; reduced-motion; target-size audit. Scripts and screenshots: /tmp/claude-0/s/577195061450/scratchpad/qa-accessibility/

## Passes
- Zero axe WCAG violations on /book (all steps incl. validation errors, deposit step), /r, /w, cancel dialog, Walk-in, New reservation, add-location, both colour schemes.
- Guest booking completes by keyboard only: visible 2px focus ring everywhere, roving radios for date/time, focus moves to the new step h1, errors summarised and first invalid field focused with aria-invalid + aria-describedby, "Test card saved" announced via role=status, confirmation h1 focused.
- Sheets/dialogs: aria-modal, page behind inert, Tab wraps, Esc closes, focus returns to opener (Walk-in, Reservation, Alerts, cancel alertdialog, reservation detail, add location). Seat mode announces and Esc cancels.
- /w live status change ("Your table is ready...") announced assertively. Reduced motion: no animation/transition >20ms anywhere tested. No horizontal overflow at 320px or 200% zoom (except finding 06). No console errors.

## Findings
See the structured result; summary: 01 tertiary text contrast fails (3.33 light / 3.36 dark), 02 focus lost to BODY after Arrive on host, 03 many controls under 44px (DESIGN.md contract), 04 Undo toast is ~21 Tab stops away, 05 aria-label does not contain visible text (2.5.3), 06 /host overflows at 200% root font at 1024, 07 heading order skips (h1 -> h3) on /r and /admin, 08 radio groups on host not roving, 09 landmark/region best-practice nits.
