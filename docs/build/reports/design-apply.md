# design-apply report

Status: **DONE**. `/DESIGN.md` + `docs/design/tokens.css` now drive `web/`. The BOSS_PLAN section 5 values are gone. Their variable and utility names still work as aliases, so no existing call site broke.
Checks: `tsc --noEmit` passes, `npm run lint` passes, vitest 35/35 passes. The dev server on 3150 (`.next-design-apply`) served `/design`, `/book`, `/host` and `/admin` at 390x844, 1180x820 and 1440x900 in light and dark: no console errors or warnings and no horizontal overflow. I killed the server by PID, removed the dist dir and reverted the tsconfig lines Next had appended. No commit.
Screenshots: `/tmp/claude-0/s/577195061450/scratchpad/design-apply/` (`_<route>-<w>-<scheme>.png`, `gal-<scheme>-N.png`, `host-toggled-light.png`).

## 1. globals.css (web/src/app/globals.css)
- Pasted tokens.css: theme-independent scales, light `:root, [data-theme=light]`, dark through `prefers-color-scheme` (`:root:not([data-theme=light])`) and `[data-theme=dark]`, `data-mode` registers, semantic aliases and the `@theme inline` mapping.
- **`dark:` variant is custom:** `[data-theme=dark]` ancestor wins, otherwise the OS applies unless a `[data-theme=light]` ancestor exists.
- **Breakpoint fix:** added `--breakpoint-sm: 640px`. Tailwind cannot order mixed rem and px breakpoints, so `sm:` was overriding `md:` and `lg:`. All breakpoints are now px: sm 640, md 768, lg 1024, xl = side 1180, 2xl 1440.
- **New tokens:** `--group-bg`, `--group-shadow` and `--group-hover`, set per register ("The Canvas Is Not a Fill Rule"):
  - operate: `--bg-elevated` + `--shadow-1` on `--bg-grouped`
  - guest: `--bg-inset`, no shadow, on plain `--bg`
  - sheet/dialog panels: `--bg-elevated-2`
- Other new tokens:
  - `--danger-solid` / `--danger-solid-pressed`: destructive fill. Carries `--text-on-accent`: white 4.67:1 light, dark text 6.97:1 dark.
  - `--switch-off`: `--text-tertiary`, 3.3:1 on elevated.
- **Base:** body is `--bg-grouped`, `--text-primary`, body 17/24. Global focus ring is `--focus-ring` 2px at 2px offset. Placeholder is `--text-secondary`.
- **Utilities:** `.tabular` is now tnum + lnum. Also `material-bar` / `bar-material`, `hairline-*` and `font-brand-display`.
- **Reduced motion:** `--motion-distance` is 0 and durations collapse to the instant value. Animations and transitions are killed, loops are off, and the press-scale is removed. Animations now use `--duration-*` and `--ease-standard` / `--ease-emphasized`.

### Legacy alias map (BOSS_PLAN name -> DESIGN.md role)
| Legacy | Role |
|---|---|
| `--surface` / `--surface-2` | `--bg-elevated` / `--bg-elevated-2` |
| `--fill-hover` | `--fill-strong` |
| `--label`, `-2`, `-3` | `--text-primary`, `--text-secondary`, `--text-tertiary` |
| `--control-border` | `--text-tertiary` (input outline kept >= 3:1 for WCAG 1.4.11; DESIGN's `--separator-strong` is about 1.7:1, so this is a deliberate deviation) |
| `--accent-text`, `--accent-solid` | `--accent` |
| `--accent-solid-hover` | `--accent-pressed` |
| `--accent-bg` | `--accent-tint` |
| `--accent-bg-hover` | `color-mix(tint, accent 6%)` (AA: 4.63:1 dark) |
| `--on-accent` | `--text-on-accent` |
| `--green*` | `status-available` |
| `--orange*` | `alert-late` |
| `--yellow*` | `status-reserved-soon` |
| `--red*` | `status-over-turn` |
| `--purple*` | `status-check-dropped` |
| `--gray*` | `status-blocked` |
| `--red-solid*` | `--danger-solid*` |
| `--green-solid` | `--status-available` |
| `--bar-bg-opaque` | `--bg-elevated` |
| `--backdrop` | `--overlay` |
| `--font-system` | `--font-ui` |
| `--r-*` | `--radius-*` |
| `--dur-fast`, `--dur` | `--duration-fast`, `--duration-base` |
| `--ease`, `--ease-out` | `--ease-standard`, `--ease-emphasized` |
| `--sidebar-w` | `--admin-sidebar` (260) |

**Meaning change:** `--bg` / `bg-bg` is now the PLAIN canvas (white / #0B0B0D). The grouped canvas is `bg-bg-grouped`. The staff shell and the gallery now use `bg-bg-grouped`; the guest shell uses `bg-bg`. These files still use `bg-bg` and now get white instead of grey: `app/page.tsx`, `app/not-found.tsx` and `app/error.tsx`. They are outside my scope; one-word fix if wanted.

## 2. Primitives (APIs unchanged; additions only)
- **Button / IconButton:**
  - `filled` is `--accent` + `--text-on-accent`. Hover is a 6% mix toward the text colour; pressed is `--accent-pressed`.
  - `tinted` is accent-tint + accent; `plain` is accent text; `gray` is fill.
  - `destructive` is `--danger-solid` + `--text-on-accent`.
  - Labels are headline 17/600. md is 44px with radius 10; lg is 50px with radius 12.
  - Disabled is `--fill` + `--text-tertiary` (no opacity).
- **StatusPill:**
  - Colours now come from the DESIGN.md roles, with the fixed glyph and word always present.
  - Pills are 24px (sm 20px), caption 12 semibold, tabular, padded 6/8.
  - New exports: `roleClasses`, `roleColor(role)`, `type StatusRole`. `STATUS_META[kind].role` was added; `tone` is kept.
  - Mapping: open -> available (circle), reserved_soon -> reserved-soon (clock), seated -> seated (user), over_time -> over-turn (alert, label "Over turn"), held -> blocked (lock), inactive -> blocked (lock, label **"Off"**), confirmed -> available, arrived -> reserved-soon, late -> alert-late, no_show -> over-turn, waiting -> waitlist-waiting (hourglass), notified -> waitlist-notified (bell). Booked, finished, cancelled and left are neutral (fill + secondary).
- **Icon:** added `circle`, `circle-filled`, `hourglass`, `star`, `leaf`, `receipt`, `sun`, `moon`.
- **Badge:** caption 24px. neutral = fill/secondary; blue = accent-tint/accent.
- **GroupedList / ListRow / Card:**
  - Radius 12 and fill from `--group-bg`, so they follow the register.
  - Rows are `min-h: var(--row-min)`: 52 guest, 48 operate.
  - Section header is footnote 600 secondary in sentence case (no all-caps). The same change applies to PageHeader eyebrow, LocationSwitcher and the gallery labels.
  - Selected row is `--accent-tint`; destructive is `--danger-text`.
- **SegmentedControl:** selected thumb is `--segment-selected`. The hard-coded dark hex is gone.
- **Switch:** on = `--status-available`; off = `--switch-off`.
- **Stepper:** fill and fill-strong.
- **Inputs (`controlClasses`):** `--bg-elevated`, `min-h: var(--control-h)` (50 guest, 44 operate), error = `--danger`.
- **Sheet / Dialog (ModalBase):** `--bg-elevated`, `--shadow-3`, `--overlay`, radius 22.
- **Toast / Banner:** success, warning and danger role tokens. The mock banner is `--fill` + secondary.
- **MockRibbon / MockBadge:** `--fill` + `--text-secondary`, as in the comps. They used to be yellow.

## 3. Shells, theme and brand
- **`ThemeScope` (new client component, `components/shell/ThemeScope.tsx`):**
  - Renders the `data-mode` wrapper for both shells.
  - On `/host` it sets `data-theme="dark"` by default. That is server-rendered on the wrapper (no flash) and mirrored onto `<html>` so portalled sheets and toasts match.
  - `ThemeToggle` (sun/moon IconButton, host only) sits in the staff bar next to `DemoClockChip`. The choice persists in `localStorage["shijiri:theme:host"]`. Every other route follows the OS (the attribute is removed).
  - Also exported: `useThemeScope`.
- **GuestShell:** plain `--bg` canvas, centred `BrandMark` in the 52px translucent bar, `--guest-column` 560, 20/32px gutters.
- **StaffShell:** `--bg-grouped` canvas, `data-mode="operate"`.
- **Brand layer:**
  - `components/shell/brand.ts` holds `{ name: "Shijiri", product, logo: null, logoDark: null }`.
  - `BrandMark` shows the logo at `--brand-logo-height` if one is configured. Otherwise it shows the text "Shijiri" in `--font-brand-display`, title-3 600, +0.04em, `--brand-accent`.
  - `Wordmark` (same props) now uses `BrandMark`.
  - To swap the brand: set `--brand-accent` and `--font-brand-display` in globals.css and the logo paths in `brand.ts`. No logo was invented.
- **layout.tsx:** themeColor is now #F2F2F6 / #0B0B0D.
- **/design gallery:**
  - Role swatches for every token.
  - A row with all 11 DESIGN.md role pills.
  - Tabular sample, radii 6/10/12/16/22/full.
  - A System/Light/Dark appearance switch.

## 4. Contrast (computed, WCAG 2.1)
- **Light:**
  - white on accent: 6.94 (pressed 9.25, hover 7.63)
  - accent on tint: 5.75 (tint-hover 4.98)
  - accent on white: 6.94
  - white on danger: 4.67
  - control border: 3.34
  - secondary on fill: 5.75
  - status text on tints: 5.4 to 6.6
- **Dark:**
  - dark text on accent: 7.07 (pressed 5.44)
  - accent on tint: 5.01 (tint-hover 4.63)
  - accent on elevated: 6.11
  - dark text on danger: 6.97
  - control border: 3.36
  - switch-off: 3.89
- tokens.css status pairs are as verified by design-system.

## 5. Left for others
- **feat-host / Boss: host layout vs comp.** `host-floor.html` has no sidebar at 1180: a 56px top bar plus a 380px right panel. StaffShell still turns into the 260px sidebar at >= 1180 on every staff route. DESIGN.md gives admin the sidebar and the host a top bar. Changing that is a shell layout decision I did not make under the time limit. Suggested approach: in StaffShell, use `useThemeScope().toggleable`, or a `variant="host"` prop on StaffShell set by `app/host/layout.tsx`, to keep the top bar + tab bar layout at all widths on `/host`.
- **Not built:**
  - The Service line signature component
  - Table tile
  - Time-slot chip
  - Guest sticky bottom action bar
  
  Feature agents should build these from `docs/design/comps/comps.css`, using `roleColor()` / `roleClasses`.
- **feat-host:** use `statusMeta(kind).role` with `roleColor()` for floor shapes, instead of `tone`/`toneClasses`.
- **Guest pages:** use `text-guest-display font-brand` for step titles; put `.tabular` on every time, count and price.
- **`app/page.tsx`, `not-found.tsx`, `error.tsx`:** decide between `bg-bg` (plain) and `bg-bg-grouped` (see the meaning change in section 1).
