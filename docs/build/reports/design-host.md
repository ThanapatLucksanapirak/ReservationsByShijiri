BINDING FOR feat-host, feat-waitlist, feat-admin: follow docs/design/host-admin.md

# design-host report

Spec: `docs/design/host-admin.md` (also binding for feat-ops on `AlertsCenter` / `DemoClockChip` styling and the alert
anti-fatigue rules in §4). Values come from DESIGN.md + docs/design/tokens.css; this spec owns /host and /admin behaviour
and layout.

Comps (built on tokens.css, screenshotted with Playwright, critiqued and iterated):
- `docs/design/comps/host-floor-dark.html` + `host-floor-dark-1180x820.png`: floor in seat mode, Needs-you cards, rail.
- `docs/design/comps/admin-payments-light.html` + `admin-payments-light-1440x900.png`: payment rules + live policy preview.

## Key decisions
- **Layout:** top bar 56 px · floor/timeline pane · 380 px rail (Upcoming | Waitlist | Seated) with "Needs you" stack.
  Detail pushes into the rail on iPad and docks as a third column on laptop. The floor stays visible in every flow. No
  centred modals on /host.
- **Honest green:** a table is Open only if it can hold a full turn before its next booking; otherwise Reserved soon.
- **Seating:** `Seat` → floor ranks the top 3 tables (1/2/3 badges) + a seat bar `Seat at T3`. Tap any table to override;
  it gives honest "Tight: …" or "too small" messages. Combos come from predefined combinations only.
- **Walk-in:** `Walk-in` → size button → `Seat now at T6` = 3 taps, no typing. If no table fits, the waitlist form appears
  inline with a range quote.
- **Alerts:** three tiers (ambient on table/row → max 3 Needs-you cards → no interruptive alerts in Phase 1). The bell
  counts only warning/critical alerts. Over-turn alerts interrupt only when someone needs that table. No sound, no looping
  motion.
- **Undo, not confirm,** for reversible actions. SMS sends wait 5 s so Undo is real. Cancel and no-show use an inline
  confirm that shows the payment outcome.
- **Optimistic updates.** A 409 reverts the change and shows a specific message where the host is looking. Changes from
  another device get a soft highlight. Polling never reorders rows under the host's finger.
- **Admin:** location list + editor with these sections: Details, Hours, Floor & tables, Turn times, Booking rules,
  Payments, Staff (placeholder). Saving is explicit through a save bar. The layout editor reuses the floor renderer.
  Turn times are shown as sentences. Payments has a live guest-policy preview and a "which rule applies" tester.

## Contrast fixes (coordinator request)
- host comp L199 / L313 (now different line numbers): white text on blue `#0A6CD8` was fine on its own, but after
  tokens.css loaded `--on-accent` became dark, which made the Walk-in button fail. Filled buttons and rank badges now use
  `--accent` + `--text-on-accent`. The Seat buttons use `--accent-tint` + `--accent` (passes). The `.count` chip is now
  `--alert-late` with dark text.
- admin comp L143: policy-version text was `--warning` (3.8:1) → now `--warning-text`.
- The detector re-run shows no blocking findings. Only advisories remain, and they are just tokens.css dark values that
  are not listed in DESIGN.md's frontmatter.
- Spec rule added: text always uses a `-text` token; never white on `--accent`.

## Requests (for Boss to route)
1. core-ui: collapse the StaffShell sidebar to an icon rail (or a menu) on /host below 1280 px so the floor has room.
2. feat-host ↔ feat-waitlist: the walk-in sheet's "Seat anyway" must open feat-host's seat mode. Agree on a callback prop
   or event.
3. feat-host: export the floor renderer from `@/features/host` so feat-admin's layout editor can reuse it.
4. feat-ops: AlertsCenter must follow the anti-fatigue rules in §4 (max 3 cards, dedupe by key, no info alerts in the
   count, over-turn alerts only when the table is needed).
5. core-domain: confirm `deriveTableStates` uses the "Open = can hold the shortest fitting turn" rule (§2.3).

## Inferences (owner not asked; listed in spec §12)
These are mine, not the owner's:
- Dark theme as the host default.
- The honest-green rule.
- Over-turn alerts interrupt only when needed.
- The 5 s delay before an SMS sends.
- "Clear table" as the button label.
- Explicit save in Admin.
- Priority labels.
- The "Next 90 min" grouping on busy nights.
