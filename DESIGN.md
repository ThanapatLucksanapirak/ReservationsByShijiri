---
name: Shijiri Reservations
description: One calm system for booking an evening (guest) and running the room (host, admin). Apple-like simplicity, light and dark at parity, a swappable brand layer.
colors:
  # Light theme values. Dark values live in docs/design/tokens.css and in the Colors section below.
  bg: "#FFFFFF"
  bg-grouped: "#F2F2F6"
  bg-elevated: "#FFFFFF"
  bg-elevated-2: "#F7F7F9"
  bg-inset: "#F2F2F6"
  fill: "#EBEBEF"
  separator: "#D8D8DE"
  separator-strong: "#C6C6CC"
  overlay: "#00000052"
  text-primary: "#111114"
  text-secondary: "#5A5A62"
  text-tertiary: "#68686F"
  text-on-accent: "#FFFFFF"
  control-border: "#85858C"
  accent: "#3B4BC8"
  accent-pressed: "#2E3BA3"
  accent-tint: "#E7E9F8"
  focus-ring: "#3B4BC8"
  brand-accent: "#1F2340"
  status-available: "#1E8A4C"
  status-reserved-soon: "#C27800"
  status-seated: "#1A78B8"
  status-over-turn: "#D63A2A"
  status-check-dropped: "#8650D0"
  status-blocked: "#8C8C93"
  waitlist-waiting: "#5E6B7E"
  waitlist-notified: "#0F8B7F"
  alert-late: "#E0671A"
  alert-vip: "#A8841C"
  alert-allergy: "#C8266E"
  success: "#1E8A4C"
  warning: "#C27800"
  danger: "#D63A2A"
typography:
  large-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Display\", \"SF Pro Text\", \"Segoe UI Variable Display\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: "41px"
    letterSpacing: "-0.022em"
  guest-display:
    fontFamily: "var(--font-brand-display)"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: "40px"
    letterSpacing: "-0.024em"
  title-1:
    fontFamily: "var(--font-ui)"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: "34px"
    letterSpacing: "-0.018em"
  title-2:
    fontFamily: "var(--font-ui)"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: "28px"
    letterSpacing: "-0.012em"
  title-3:
    fontFamily: "var(--font-ui)"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "25px"
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "var(--font-ui)"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "22px"
    letterSpacing: "-0.006em"
  body:
    fontFamily: "var(--font-ui)"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "24px"
    letterSpacing: "-0.006em"
  callout:
    fontFamily: "var(--font-ui)"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "22px"
  subhead:
    fontFamily: "var(--font-ui)"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "20px"
  footnote:
    fontFamily: "var(--font-ui)"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
  caption:
    fontFamily: "var(--font-ui)"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
    letterSpacing: "0.01em"
  numeral:
    fontFamily: "var(--font-ui)"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "22px"
    fontFeature: "\"tnum\" 1, \"lnum\" 1"
rounded:
  xs: "6px"
  sm: "10px"
  md: "12px"
  lg: "16px"
  xl: "22px"
  full: "9999px"
spacing:
  "0": "0px"
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
  "12": "48px"
  "16": "64px"
  "20": "80px"
components:
  button-filled:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.text-on-accent}"
    typography: "{typography.headline}"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "50px"
  button-filled-pressed:
    backgroundColor: "{colors.accent-pressed}"
  button-tinted:
    backgroundColor: "{colors.accent-tint}"
    textColor: "{colors.accent}"
    rounded: "{rounded.sm}"
    height: "44px"
  button-plain:
    textColor: "{colors.accent}"
    height: "44px"
  list-group:
    backgroundColor: "{colors.bg-elevated}"
    rounded: "{rounded.md}"
  list-row:
    typography: "{typography.body}"
    padding: "11px 16px"
    height: "52px"
  segmented-track:
    backgroundColor: "{colors.fill}"
    rounded: "{rounded.sm}"
    padding: "0 2px"
    height: "44px"
  status-pill:
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "2px 8px 2px 6px"
    height: "24px"
  sheet:
    backgroundColor: "{colors.bg-elevated}"
    rounded: "{rounded.xl}"
---

# Design System: Shijiri Reservations

> **Binding.** This file and `docs/design/tokens.css` are the design authority for every screen in `web/`. Role names below (`--bg`, `--text-secondary`, `--status-seated` ...) are the contract that `docs/design/guest-flow.md` and `docs/design/host-admin.md` reference. Hex values may be tuned later; role names will not change.
>
> **Inferences (owner not reachable when written):** the evening/service-line signature, the "Evening ink" accent hue, the status hue assignments, host defaulting to dark, and every brand-layer default are design-system inferences from PRODUCT.md and the owner's Apple-like direction. Replace brand defaults when the owner's website and logo arrive (see Brand layer).

## Overview

**Creative North Star: "The Evening Service"**

A tasting-menu evening has a shape: the room opens at five, fills, settles into long unhurried turns, and closes late. Everything in Shijiri's interface is organised around that one shape. Guests choose a moment *in the evening*, not a cell in a grid; hosts read the same evening as a live service line with a "now" mark moving through it. One quiet visual language, Apple-like in its manners (system type, grouped inset lists, segmented controls, translucent bars, soft radii, one restrained accent), runs in two registers:

- **Guest register ("an evening, booked").** `data-mode="guest"`. Centred 560px column, generous air, one decision per screen, large calm titles, the brand layer visible (logo slot, brand display face for the page title only). Feels like a good maître d': confident, brief, unhurried. Follows the system light/dark preference.
- **Operate register ("the room, at a glance").** `data-mode="operate"`. Host stand on an iPad in a dim room, admin on a laptop. Same tokens, tighter rhythm, more on screen, nothing decorative. Status is always colour + shape + word. The host surface defaults to dark (dim-room scene) with a one-tap theme toggle; admin follows the system.

What this system refuses: the luxury-restaurant cliché (black and gold, script fonts, full-bleed food photography we don't have), the marketplace-utility cliché (red brand buttons, star ratings, dense card grids), glass and gradients as decoration, and any invented logo.

**Key Characteristics:**
- System font stack for all UI; an optional brand display face is allowed only on guest page titles.
- Grouped inset lists on `--bg-grouped` are the default container; cards are rare and never nested.
- One interactive accent ("Evening ink" indigo). Brand colour lives in `--brand-accent` and never replaces semantics.
- Status vocabulary of 14 named roles, each with a glyph and a label; never colour alone.
- Tabular numerals everywhere a time, count, party size or price appears.
- Light and dark are designed together; dark is first-class, not an inversion.

## Colors

Restrained strategy: cool-neutral greys with the faintest ink tint, one indigo accent for action and selection, and a disciplined status palette that only appears where it carries meaning.

### Primary
- **Evening Ink** (`--accent` #3B4BC8 light / #8592FF dark): primary buttons, links, selected segment, selected time slot, selected table outline, focus ring. Pressed: `--accent-pressed` #2E3BA3 / #6E7CF0. Soft fill for tinted buttons and selected rows: `--accent-tint` #E7E9F8 / #252A4A.
- **Text on accent** (`--text-on-accent` #FFFFFF light / #0B0B0D dark): in dark mode the accent is a light indigo carrying dark text (7.1:1). Never put white text on the dark-mode accent.

### Brand layer
- **Brand Accent** (`--brand-accent` default #1F2340 light / #E6E7F0 dark, a neutral ink): wordmark colour, the hairline rule under the guest page title, the occasion mark on confirmation. Never used for buttons, status or links unless the owner's colour also passes 4.5:1 against `--text-on-accent` in both themes, in which case `--accent` may adopt it.

### Neutral
- **Canvas** (`--bg` #FFFFFF / #0B0B0D): plain pages, guest steps without grouped lists.
- **Grouped canvas** (`--bg-grouped` #F2F2F6 / #0B0B0D): a *page canvas* behind grouped lists, settings, host panels. In dark mode it equals `--bg` by design (as in iOS), so it must never be used as the fill of a block, chip or group.
- **Inset** (`--bg-inset` #F2F2F6 / #1C1C1F): the fill for a block that sits on the plain `--bg` canvas: guest summary rows, date and time chips, a grouped list placed on a white guest page, search fields. Visible in both themes.
- **Raised** (`--bg-elevated` #FFFFFF / #1C1C1F) and **raised 2** (`--bg-elevated-2` #F7F7F9 / #2A2A2E): list groups, sheets, popovers; level 2 for rows inside a raised panel and hover.
- **Fill** (`--fill` #EBEBEF / #2C2C30): segmented-control track, stepper buttons, search fields, inactive chips.
- **Separator** (`--separator` #D8D8DE / #2E2E33, hairline 1px; 0.5px on 2x screens via the `--hairline` token) and `--separator-strong` #C6C6CC / #3A3A40 for input borders.
- **Overlay** (`--overlay` rgba(0,0,0,.32) / rgba(0,0,0,.56)): scrim behind sheets and dialogs.
- **Text**: `--text-primary` #111114 / #F4F4F6; `--text-secondary` #5A5A62 / #A9A9B1 (6.1:1 / 7.3:1 on every surface, safe for body copy and placeholders); `--text-tertiary` #68686F / #95959C for captions, meta lines and disabled labels: still ≥ 4.5:1 on every surface it sits on (light: bg 5.5, grouped 5.0, elevated-2 5.2, fill 4.7; dark: bg 6.6, elevated 5.7, elevated-2 4.8, fill 4.7) while staying visibly lighter than secondary. Never lighten it again for "subtlety": readable text uses tertiary or stronger, decoration may use `--separator`. `--control-border` #85858C / #7A7A82 is its own token (not an alias of tertiary): input outlines and the switch-off track keep ≥ 3:1 non-text contrast (WCAG 1.4.11) on bg, grouped and fill.

### Status and semantics
Every role has three tokens: the role itself (`--status-seated`, fill/icon/border, ≥3:1 against surfaces), `-bg` (a tint for pills and rows) and `-text` (AA ≥4.5:1 on both the tint and `--bg-elevated`). Values light / dark:

| Role | Base | Text | Glyph (required) | Floor shape treatment |
|---|---|---|---|---|
| `status-available` | #1E8A4C / #3DCB7E | #17693A / #5FDC97 | open circle | outline only, no fill ("an empty table") |
| `status-reserved-soon` | #C27800 / #F5B03A | #8A5300 / #FFC867 | clock | dashed outline + time label ("19:30") |
| `status-seated` | #1A78B8 / #4AB0F0 | #14598A / #7CC6F5 | filled circle (person) | solid tint fill + turn bar |
| `status-over-turn` | #D63A2A / #FF6A55 | #A82A1D / #FF8A7A | exclamation in triangle | solid fill + 2px ring + "+12 min" |
| `status-check-dropped` | #8650D0 / #B88AFF | #6A39AE / #CBA8FF | receipt | solid tint fill + receipt glyph (turning soon) |
| `status-blocked` | #8C8C93 / #6E6E76 | #55555C / #A3A3AB | lock | diagonal hatch, no fill |
| `waitlist-waiting` | #5E6B7E / #93A3BC | #4A5566 / #AFBCD0 | hourglass | n/a (list) |
| `waitlist-notified` | #0F8B7F / #33CDB8 | #0B6A61 / #5ED9C8 | bell | n/a (list), shows countdown |
| `alert-late` | #E0671A / #FF8E42 | #A8470A / #FFA86B | clock with exclamation | badge on reservation row |
| `alert-vip` | #A8841C / #E2C25A | #7A5E0E / #ECD27E | star | badge / tag |
| `alert-allergy` | #C8266E / #FF5E9C | #A01D57 / #FF8AB6 | leaf with exclamation | badge / tag; always spells the allergen |
| `success` | = available | = available | checkmark | toasts, confirmations |
| `warning` | = reserved-soon | = reserved-soon | triangle | banners |
| `danger` | = over-turn | = over-turn | octagon / x | destructive buttons, errors |

Domain mapping (BOSS_PLAN `TableLiveStatus`): `open → status-available`, `reserved_soon → status-reserved-soon`, `seated → status-seated`, `over_time → status-over-turn`, `held → status-blocked` (label "Held"), `inactive → status-blocked` (label "Off"). `status-check-dropped` is reserved for when POS data exists (Square, later); render it if the domain ever emits it.

### Named Rules
**The Three Signals Rule.** Every status shows colour, a glyph and a word (or a number with a unit). Remove the colour and the screen must still be fully readable; this is how deuteranopes and a glare-washed iPad both get the truth.

**The Canvas Is Not a Fill Rule.** Groups and chips use `--bg-elevated` when the page is `--bg-grouped`, and `--bg-inset` when the page is `--bg`. `--bg-grouped` and `--bg` are canvases only; in dark mode they are the same colour, so using either as a block fill makes the block disappear.

**The One Ink Rule.** `--accent` means "you can act here" or "this is selected". It never decorates, never marks status, and is never used for a heading.

**The Quiet Status Rule.** Status colour appears only on elements that carry state (pills, table shapes, alert badges, the service line). Backgrounds, headers and navigation stay neutral, so an over-turn table is the loudest thing in the room.

## Typography

**UI font:** `--font-ui`: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Precise, native, invisible; it renders as SF Pro on the host's iPad.
**Brand display font:** `--font-brand-display`, default `var(--font-ui)`. Slot for the owner's website heading face; used only for the guest page title (`guest-display`) and the wordmark fallback. Never in Operate mode, never for body, labels, buttons or data.
**Numerals:** `--font-numeric-features: "tnum" 1, "lnum" 1` via the `.tabular` utility (or `font-variant-numeric: tabular-nums lining-nums`) on every time, countdown, party size, cover count, table number and price.

### Hierarchy
Fixed rem scale (no fluid type). Values: size / line-height / weight / tracking.
- **Large title** 34/41 700 −0.022em: staff page titles in the nav bar ("Tonight", "Settings").
- **Guest display** 34/40 600 −0.024em on phone, 40/46 at ≥768px: guest step titles ("Choose a time"). Brand face if supplied.
- **Title 1** 28/34 700: sheet titles, confirmation headline. **Title 2** 22/28 700: section heads in admin. **Title 3** 20/25 600: panel heads on host.
- **Headline** 17/22 600: list-row primary text, guest names, button labels. **Body** 17/24 400: paragraphs, policies (measure ≤ 65ch).
- **Callout** 16/22: secondary body in guest flow. **Subhead** 15/20: row subtitles, metadata in Operate. **Footnote** 13/18: helper text, legal, policy footnotes. **Caption** 12/16 500 +0.01em: pill labels, axis labels on the service line. Nothing essential below 12px; host-stand text that must read at arm's length is ≥15px.
- **List-section header**: footnote 13/18, 600, `--text-secondary`, sentence case (not all-caps), 8px above the group, 32px above that.

## Layout

4px base grid; tokens `--space-1` (4) … `--space-20` (80). Default rhythm: 16px inside rows, 24px between groups, 32–48px between sections; more space above a heading than below.

**Breakpoints (min-width):** base = 390 phone; `md` 768 (small tablet, portrait iPad); `lg` 1024 (iPad landscape); `xl` 1180 (iPad Air/Pro 11 landscape: the host stand's design size); `2xl` 1440 (laptop: admin's design size).

- **Guest:** single centred column, `max-width: 560px`, 20px side margins on phone, 32px at ≥768. Primary action sits in a sticky bottom action bar on phone (translucent bar, safe-area padding), inline under the content at ≥768. One decision per screen.
- **Host (1180×820 landscape):** top nav bar (56px) → body split: floor/timeline area (flex 1) + right column 380px (Upcoming / Waitlist via segmented control). Portrait 768–1023: right column becomes a bottom sheet with a 3-state detent. Row density: 52px min rows; 44px absolute minimum for any target.
- **Admin (1440):** left sidebar 260px (grouped nav) + content max 880px, settings as grouped inset lists; editors that need width (floor layout) may use the full content area.
- Touch target: `--target-min: 44px` for every interactive element, including table shapes on the floor and the segmented-control segments. Hit area may exceed visual size.
- Safe areas: bars use `env(safe-area-inset-*)`.

## Elevation & Depth

Tonal layering first, shadow second. In light mode, raised surfaces are white on `--bg-grouped` with almost no shadow; in dark mode, elevation is expressed by lighter surfaces (`--bg-elevated`, `--bg-elevated-2`) plus a 1px top highlight, because shadows disappear on black.

**Shadow Vocabulary**
- `--shadow-1` (light `0 1px 2px rgba(17,17,20,.06), 0 0 0 0.5px rgba(17,17,20,.04)`; dark `0 0 0 1px rgba(255,255,255,.06)`): list groups on plain `--bg`, table tiles.
- `--shadow-2` (light `0 4px 16px rgba(17,17,20,.08), 0 1px 3px rgba(17,17,20,.06)`; dark `0 8px 24px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.08)`): popovers, menus, floating action bars.
- `--shadow-3` (light `0 12px 40px rgba(17,17,20,.16), 0 2px 8px rgba(17,17,20,.08)`; dark `0 16px 48px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.1)`): sheets and dialogs.

**Bar material** (`--bar-bg` rgba(249,249,251,.78) / rgba(22,22,24,.74) with `backdrop-filter: saturate(180%) blur(20px)`; opaque fallback `--bg-elevated` via `@supports not (backdrop-filter: blur(1px))`, and opaque under `prefers-reduced-transparency`). Used on exactly two things: the top nav bar and the guest bottom action bar. Nowhere else; translucency is a function (content scrolls under), not a decoration.

## Shapes

Soft, consistent radii; continuous-looking corners. `--radius-xs` 6 (tags, small badges, table tiles on dense floors), `--radius-sm` 10 (buttons, inputs, segmented control, time-slot chips), `--radius-md` 12 (grouped list groups, cards), `--radius-lg` 16 (side panels, popovers, admin canvases), `--radius-xl` 22 (sheets' top corners, the guest confirmation summary), `--radius-full` (pills, avatars, round tables). Nested radius = outer radius − padding. Borders are 1px hairlines in `--separator`; inputs use `--separator-strong`. No one-sided accent bars.

Floor-plan shapes: `square`/`rect` tables use `--radius-xs`; `round` tables use `--radius-full`. Their state treatment is in the status table above.

**Iconography:** one inline SVG set (BOSS_PLAN `Icon`), 24px grid, 1.75px stroke, round caps and joins, `currentColor`, no fills except the "filled" variants of status glyphs (seated, star). Sizes 16 (in pills), 20 (rows), 24 (bars). Icons never stand alone on a control without an accessible name. No emoji or Unicode glyphs as icons.

## Components

**Buttons.** Calm and native. `filled` (accent fill, `--text-on-accent`, headline weight, 50px tall in guest primary actions, 44px elsewhere, `--radius-sm`), `tinted` (`--accent-tint` fill, accent text), `plain` (accent text, no chrome, still 44px hit area), `destructive` (danger fill or danger text in plain form), `secondary/gray` (`--fill` with `--text-primary`). States: hover = 6% darker (light) / 8% lighter (dark) via `color-mix`; pressed = `--accent-pressed` + `scale(.98)` 100ms; focus = `--focus-ring` 2px solid, 2px offset; disabled = `--fill` background + `--text-tertiary` label, no opacity tricks; loading = label kept for width, spinner replaces leading icon, `aria-busy`.

**Grouped inset list** (the workhorse). `--bg-elevated` group, `--radius-md`, on `--bg-grouped`, 16px side inset on phone (full content width in admin). Rows: min 52px guest / 48px Operate (never below 44), 16px horizontal padding, separators inset to the text start. Row anatomy: leading (icon/avatar/status glyph) · title (headline) + subtitle (subhead, secondary) · trailing (value in secondary, tabular; or switch/chevron). Hover `--bg-elevated-2`; pressed `--fill`; selected = `--accent-tint` + leading check.

**Segmented control.** `--fill` track, 2px side padding, `--radius-sm`; selected segment = `--bg-elevated` (light) / `#636366`-ish `--segment-selected` (dark) with `--shadow-1`, headline 15px. Every segment button is a full 44px-tall box (md: the 44px track, pill drawn 2px inside; sm: 36px track, the button overhangs it by 4px each side). Radiogroup semantics with a roving tabindex: one Tab stop per group (the checked segment), Left/Right/Up/Down move and select with wrap, Home/End jump; same pattern as the /book date and time radios. Used for: party-size-independent choices (Lunch/Dinner), host right panel (Upcoming / Waitlist), admin view switches. Max 5 segments.

**Time-slot chip** (guest signature). 44px min height, `--radius-sm`, `--fill` background, tabular headline time ("7:30"). Selected = accent fill + `--text-on-accent`; unavailable times are not rendered (never shown disabled-but-visible in a way that suggests availability); "Few left" uses a 6px `--status-reserved-soon` dot + the word, never colour alone.

**Service line** (signature component). A 6px rounded track spanning the service period, ticks every hour labelled in caption tabular. Guest: segments shaded `--accent-tint` where times exist, the selected time marked by a 2px accent pin. Host: each table/booking rendered as a bar in its status colour; a 2px `--text-primary` "now" mark with a caption time label moves across. The same component, two registers: it is how both audiences see "the evening".

**Status pill.** `-bg` tint + `-text` label + 16px glyph, caption type, `--radius-full`, 24px tall. On the floor, the equivalent is the table shape treatment. Alerts (late, VIP, allergy) use the same anatomy and stack in a fixed order: allergy, VIP, late.

**Table tile** (host floor). Shape per table (`--radius-xs` or full), name in headline tabular ("T5"), party/covers in subhead, turn bar (2px, fills with elapsed turn), state treatment from the status table, selected = 3px `--accent` outline at 2px offset. Min hit size 56px at 1180.

**Sheet / dialog.** Bottom sheet on phone (`--radius-xl` top corners, grabber 36×5 `--fill`), centred 540px dialog ≥768, `--shadow-3`, `--overlay` scrim, focus trapped, Esc closes, focus returns. Title 1 (or title 3 in Operate). Primary action bottom-right on ≥768, full-width on phone.

**Inputs.** 44px min height (50 in guest), `--bg-elevated` with 1px `--separator-strong` (or borderless inside a grouped list row), `--radius-sm`; label always visible above (footnote 600 secondary), helper text footnote, error = `--danger-text` + icon + message naming the fix, `aria-describedby`. Placeholder uses `--text-secondary`, never the only label. Party size uses the Stepper (− value +, 44px buttons, tabular value).

**Navigation bars.** Top: translucent bar material, 52px (guest) / 56px (Operate), title centred on phone (inline) and large title collapsing on scroll where a page scrolls. Guest top bar holds the brand slot (logo or wordmark) centred and a back chevron leading. Staff: location switcher leading, page title, demo clock chip + alerts trailing.

**Switch.** iOS 51×31 visual; the hit area is 51×45 (an `::after` expander), and with a `label` the whole row is a `<label>` so tapping the text toggles it.

**Toasts.** Top centre, polite (errors assertive). The toast region is the first element in `<body>`, so a toast's action ("Undo") is the first Tab stop from the top of the page and stays reachable while a sheet is open. Ctrl+Z / ⌘Z runs the newest toast's action unless focus is in a text field; the shortcut is in the action's accessible description (`aria-keyshortcuts` + a screen-reader hint).

**Shell.** The demo ribbon is a named region ("Demo notice"), `--ribbon-h` 28px. Staff sidebar pages (/admin, /ops at ≥ 1180px) are one 100dvh column: ribbon + shell, `<main>` scrolls, so the sidebar foot is always fully visible. The staff bar/sidebar is a `<header>` (banner) holding the `nav`.

**Banners and empty states.** Banners: `-bg` tint, glyph, one sentence, optional plain action; mock banners use `--fill` + "Demo" label. Empty states teach the next action in one sentence plus one button; no illustrations invented.

**Brand slot (`BrandMark`).** Renders the owner's logo (`/brand/logo.svg`, `/brand/logo-dark.svg`) at `--brand-logo-height` (28px phone / 32px ≥768) if configured; otherwise renders the name "Shijiri" as live text in `--font-brand-display`, title-3, `--brand-accent`, tracking +0.04em. That text fallback is not a logo and must never be turned into one. Brand config lives in one file (`web/src/brand/brand.ts` suggested: name, logo paths, accent, display font) plus the three `--brand-*` CSS tokens.

### Motion
Motion conveys state, nothing else. Durations: `--duration-instant` 100ms (press), `--duration-fast` 160ms (hover, segmented thumb, toggles), `--duration-base` 240ms (row expand, toasts, panel swaps), `--duration-slow` 360ms (sheets, guest step transitions). Easings: `--ease-standard` cubic-bezier(.2,0,0,1) (ease-out, default), `--ease-emphasized` cubic-bezier(.32,.72,0,1) (sheets, iOS-like settle), `--ease-exit` cubic-bezier(.4,0,1,1). Guest step change: content cross-fades with an 8px rise, 240ms. Host: no entrance choreography; state changes (a table turning seated) animate colour/fill 240ms once. The "now" mark moves without animation (it updates on poll). **Reduced motion:** under `prefers-reduced-motion: reduce` all translate/scale motion is removed (`--motion-distance: 0`), durations collapse to `--duration-instant` opacity fades, and nothing loops or pulses (an over-turn table does not blink, ever).

## Do's and Don'ts

### Do:
- **Do** use role tokens only (`var(--text-secondary)`, Tailwind `text-text-secondary`); never raw hex in components.
- **Do** put `.tabular` (tnum + lnum) on every time, countdown, party size, cover count and price.
- **Do** pair every status with its glyph and a word: "Seated · 1h 12m", "Over by 12 min", "Notified · 4:12".
- **Do** keep every interactive element ≥44×44px, with the 2px `--focus-ring` at 2px offset visible on keyboard focus.
- **Do** design and check every screen in light and dark; the host stand is a dim room, so dark is the host default.
- **Do** keep the guest flow to one decision per screen with the primary action in the bottom action bar on phone.
- **Do** route all brand expression through `--brand-accent`, `--font-brand-display` and the `BrandMark` slot.

### Don't:
- **Don't** invent a logo, monogram, crest or illustration for Shijiri; use the text wordmark fallback until assets arrive.
- **Don't** use the brand display face in Operate mode, on buttons, labels, inputs or numbers.
- **Don't** use `--accent` for status, decoration or headings, or status colours for anything that isn't state.
- **Don't** use colour alone, blinking, or pulsing to signal urgency.
- **Don't** use gradients, glassmorphism beyond the two bars, gradient text, one-sided accent bars on cards, or nested cards.
- **Don't** use all-caps tracked eyebrows/kickers above headings or numbered section labels.
- **Don't** show white text on the dark-mode accent; use `--text-on-accent`.
- **Don't** use stock food photography or fabricated menus, prices or testimonials; leave a labelled placeholder.
