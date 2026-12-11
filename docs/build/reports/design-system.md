BINDING FOR ALL UI WORK: follow /DESIGN.md and docs/design/tokens.css

# design-system report

## REQUEST to Boss / core-ui
**Apply docs/design/tokens.css to web/src (globals + Tailwind theme) and align UI primitives to DESIGN.md.**
- Paste `docs/design/tokens.css` into `web/src/app/globals.css` right after `@import "tailwindcss";` (it replaces the create-next-app `:root`/`body` rules and already contains the Tailwind v4 `@theme inline` block; web/ is on Tailwind 4.3).
- `GuestShell` wrapper: `data-mode="guest"`. `StaffShell` wrapper: `data-mode="operate"`. Host route defaults to `data-theme="dark"` on `<html>` with a one-tap toggle; everything else follows the OS. `[data-theme]` always beats `prefers-color-scheme`.
- Reference CSS for primitives (buttons, segmented control, grouped list/rows, pills, switch, stepper, bars, table tiles, service line) is in `docs/design/comps/comps.css` and the three comps. Port, don't link.

## The system in brief
- **North Star "The Evening Service":** one Apple-like language (system font, grouped inset lists, segmented controls, translucent bars, soft radii, one restrained accent) in two registers: guest = "an evening, booked" (560px column, one decision per screen, brand slot); operate = "the room, at a glance" (host 1180 landscape, admin 1440, denser, nothing decorative).
- **Signature component: Service line**: the evening (service hours) as a 6px track. Guest: available windows + selected-time pin. Host: bookings in status colours + a moving "now" mark.
- **Colour:** neutral greys + "Evening ink" indigo accent (#3B4BC8 / #8592FF; dark accent carries dark text via `--text-on-accent`). 14 status/alert roles, each `--role`, `--role-bg`, `--role-text` (text ≥4.5:1 on tint and surface; base ≥3:1), every one paired with a fixed glyph and a word (DESIGN.md status table). TableLiveStatus mapping included.
- **Type:** system stack; HIG-style scale large-title 34 → caption 12; `guest-display` 34/40 (40/46 ≥768) in `--font-brand-display`, guest titles only; `.tabular` for all times/counts/prices.
- **Scales:** 4px spacing (`--space-1..20`), radii 6/10/12/16/22/full, shadows `--shadow-1..3` (Tailwind `shadow-elev-1..3`), motion 100/160/240/360ms, `--ease-standard` / `--ease-emphasized`, reduced-motion = no movement, no loops. Targets ≥44px. Breakpoints md 768 · lg 1024 · xl 1180 · 2xl 1440 (base 390).
- **Brand layer:** `--brand-accent` (neutral ink default), `--font-brand-display` (defaults to system UI), `--brand-logo-height`, a `BrandMark` slot that shows `/brand/logo(-dark).svg` if present, or else "Shijiri" as live text. No invented logo.

## Fix from coordinator (dark-mode grouped lists)
In dark mode `--bg-grouped` equals `--bg` (as in iOS). That is intended for page canvases, but blocks filled with `--bg-grouped` disappeared. Fix: **new token `--bg-inset`** (#F2F2F6 / #1C1C1F, Tailwind `bg-bg-inset`) for any block, chip or group sitting on plain `--bg`. New DESIGN.md rule, "The Canvas Is Not a Fill Rule": use `--bg-elevated` on `--bg-grouped` pages and `--bg-inset` on `--bg` pages; never use `--bg-grouped` or `--bg` as a fill.

## Compatibility notes
- BOSS_PLAN §5 names are kept as **legacy aliases** in tokens.css (`--surface`, `--surface-2`, `--label`, `--label-2/3`, `--accent-text`, `--on-accent`, `--green/orange/yellow/red/purple/gray` + `-bg`/`-text`). One change in meaning: BOSS_PLAN's `--bg` meant the grouped canvas; now `--bg` is the plain canvas and `--bg-grouped` is the grouped canvas. Prefer role names in new code.
- `status-check-dropped` has no Phase 1 domain source (it needs POS data). The token is defined so it is ready later.

## Comps (verified in light and dark with Playwright at 1x)
- `docs/design/comps/guest-time.html` (390 phone), `host-floor.html` (1180×820, dark by default), `admin-location.html` (1440). Append `?theme=light|dark`. Screenshots: `docs/design/comps/*-{light,dark}.png`.
- Detector: no blocking findings; the 9 advisories are radius notes on nested/indicator radii (segment thumb 8 = 10−2, 1px pins).

## Inferences (owner not reachable)
These were inferred, not confirmed: the evening/service-line signature, the indigo accent hue, the status hue assignments, host defaulting to dark, and the brand defaults. The impeccable direction roll ran degraded (network blocked) and the owner could not be asked, so the owner's pinned Apple-like direction was built as given. Swap the brand tokens when the website and logo arrive.
