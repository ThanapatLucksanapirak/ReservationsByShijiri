# core-ui report (Core agent 1)

Status: **DONE**. Scaffold, design tokens, 30 UI primitives, shells, stubs and placeholder routes are in `web/`.
All gates green: `npm run lint`, `npm run typecheck`, `npm test` (35 tests), `NEXT_DIST_DIR=.next-core-ui npx next build`.
Dev server on 3101 rendered `/`, `/design`, `/book`, `/host`, `/admin`, `/ops`, `/r/x`, `/w/x` at 390x844, 1024x768, 1180x820 and
1440x900 in light and dark with **no console errors/warnings and no horizontal overflow** (Playwright). Server killed. No git commit.

## 1. DECISION NEEDED FROM BOSS: palette conflict (BOSS_PLAN section 5 vs /DESIGN.md)

While I was building, the design-system agent published `/DESIGN.md` + `docs/design/tokens.css` and asked core-ui to paste
`tokens.css` into `globals.css`. It differs from my contract: indigo accent `#3B4BC8` instead of system blue `#007AFF`,
`[data-theme]` overrides and a dark-by-default host screen instead of "prefers-color-scheme only", and `--bg` meaning the
plain canvas instead of the grouped one. Its own report says the indigo hue and dark-host default were inferred, not confirmed.

What I did: **kept BOSS_PLAN section 5 / my task spec** (system blue, OS-driven light/dark) and did NOT paste tokens.css.
To keep both vocabularies working I added **alias tokens**: every role name from DESIGN.md (`bg-bg-elevated`,
`text-text-secondary`, `bg-status-seated-bg`, `shadow-elev-1`, `rounded-xs/xl`, `xl:` = 1180px, `bar-material`, ...) resolves to
the Boss-plan values. Shells carry `data-mode="operate" | "guest"`. Not done: `data-theme` switching, host dark default,
the "service line" component, brand font slot (aliases to the system font).
If Boss wants the DESIGN.md palette instead: all colours are CSS variables in one file (`web/src/app/globals.css`, `:root`
and the dark `@media` block); primitives never hard-code brand colours, so it is a values-only change plus a contrast re-check.

Role -> colour family used by the aliases: status-available=green, status-reserved-soon=orange, status-seated=blue (accent),
status-over-turn=red, status-check-dropped=purple, status-blocked=gray, waitlist-waiting=yellow, waitlist-notified=purple,
alert-late=orange, alert-vip=yellow, alert-allergy=red, success/warning/danger=green/orange/red.

## 2. Versions and dependencies

| Package | Version |
|---|---|
| next | 16.5.1 (Turbopack; App Router; `params` is a Promise) |
| react / react-dom | 19.3.1 |
| tailwindcss / @tailwindcss/turbopack | 4.3.3 (CSS-first `@theme`, loaded through `turbopack.rules` in next.config.ts: there is NO postcss config and no tailwind.config) |
| typescript | 5.9.3 |
| eslint / eslint-config-next | 10 / 16.5.1 |

Dev deps added: `vitest@5`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`,
`@testing-library/user-event`. `@types/node` bumped ^20 -> ^22 (vitest peer requirement; matches Node 22).
No runtime dependencies added (no shadcn, no clsx, no tailwind-merge, no icon package).

Scripts: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:watch`.

### Things every agent should know about this Next version
- **Next 16.5 is newer than most training data.** Bundled docs: `web/node_modules/next/dist/docs/`. `web/AGENTS.md` is written by `next dev` itself.
- `cacheComponents` (and `partialPrefetching`) are **OFF** in `next.config.ts` (create-next-app turns them on). With them on, any
  page reading `params` / request data outside `<Suspense>` fails the build, and hidden routes stay mounted. Off = classic dynamic behaviour.
- Dynamic route props: `{ params }: { params: Promise<{ token: string }> }` then `await params` (server) or `use(params)` (client).
- `error.tsx` receives `{ error, retry }` in 16.5 (`reset` was the old name; root `error.tsx` accepts both).
- Do not use the generated global helper types (`PageProps<"/x">`, `LayoutProps<"/x">`): they come from per-distDir generated files. Type props explicitly.
- `devIndicators: false` (the floating "N" badge covered the tab bar). Error overlays still show.
- Vitest config is `vitest.config.mts` (not `.ts`: Vite warns about ESM-in-CJS otherwise). Two projects: `unit` = `src/**/*.test.ts` in node,
  `dom` = `src/**/*.test.tsx` in jsdom with `vitest.setup.ts` (jest-dom matchers, cleanup, matchMedia stub). Import `describe/it/expect/vi` from `vitest` (no globals).

## 3. distDir / tsconfig concurrency finding

- `next.config.ts`: `distDir: process.env.NEXT_DIST_DIR || ".next"`. `.gitignore` and ESLint ignore `.next-*/`.
- On every start `next dev` checks that tsconfig `include` contains the two **literal** strings `<distDir>/types/**/*.ts` and
  `<distDir>/dev/types/**/*.ts` and rewrites tsconfig.json if not (a glob like `.next-*/types/**` does not satisfy it).
  Fix: tsconfig.json pre-lists those entries for `.next`, `.next-core-ui`, `.next-core-domain`, `.next-feat-{guest,host,waitlist,admin,ops}`
  and `.next-test-1` ... `.next-test-5`. Verified: two dev servers with different NEXT_DIST_DIR values started together, and a
  `next build`, left tsconfig.json byte-identical (md5 unchanged).
- **Testers: use `NEXT_DIST_DIR=.next-test-N`** (N = 1..5). Any other label still works; Next just appends two lines to tsconfig.json once (harmless, but it is a shared file).
- `exclude` contains `.next` and `.next-*`, so stale generated type dirs from other agents can never break `tsc --noEmit`
  (verified by deleting a dist dir and by typechecking after a build). `next build` still type-checks the app.
- `next-env.d.ts` is rewritten by whichever server/build ran last (it points at that distDir). It is gitignored and harmless: a missing target is ignored by tsc.
- **Killing servers:** start with `NEXT_DIST_DIR=.next-<label> node node_modules/.bin/next dev -p <port> & echo $!` and kill that PID.
  With `npx next dev &`, `$!` is the npx wrapper and the real server survives the kill.

## 4. Design tokens (`web/src/app/globals.css`)

CSS variables, light by default, dark through `@media (prefers-color-scheme: dark)` only; `color-scheme: light dark`.
Each is also a Tailwind colour (`bg-surface`, `text-label-2`, `border-separator`, ...).

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #F2F2F7 | #000000 | grouped page background |
| `--surface` | #FFFFFF | #1C1C1E | cards, lists, sheets |
| `--surface-2` | #F2F2F7 | #2C2C2E | wells, hover rows |
| `--fill` / `--fill-hover` | #E5E5EA / #DCDCE1 | #3A3A3C / #48484A | gray buttons, segmented track, skeleton |
| `--label` | #000000 | #FFFFFF | primary text |
| `--label-2` | #5A5A5F | #AEAEB2 | secondary text (AA everywhere) |
| `--label-3` | #8E8E93 | #636366 | decorative only (chevrons); never for text |
| `--separator` | rgba(60,60,67,.22) | rgba(84,84,88,.65) | hairlines |
| `--control-border` | #7C7C82 | #8E8E93 | input outlines (>= 3:1) |
| `--accent` | #007AFF | #0A84FF | focus ring, icons, selection (UI, not body text) |
| `--accent-text` | #0066D6 | #4DA3FF | blue text / plain buttons |
| `--accent-solid` / `-hover` | #0071E3 / #0062C4 | same | filled button background (white on #007AFF is only 4.02:1, so filled buttons use this) |
| `--accent-bg` / `-hover` | #E8F2FF / #E0EEFF | #0A2A4D / #0E3560 | tinted buttons, selected nav |
| `--on-accent` | #FFFFFF | #FFFFFF | text on accent-solid / red-solid |
| `--red-solid` / `-hover` | #D70015 / #B80012 | same | destructive button background |
| `--green-solid` | #248A3D | same | switch "on" track |
| status `--green --orange --red --yellow --purple --gray` | base | base | graphics only |
| status `-bg` | tint | tint | pill / banner background |
| status `-text` | AA text | AA text | text on its `-bg`, on surface and on bg |

Other: radii `rounded-sm` 10 / `rounded-md` 12 / `rounded-lg` 16 (also `xs` 6, `xl` 22, `full`); shadows `shadow-1` (cards), `shadow-2` (sheets, toasts);
type utilities `text-large-title` (34/41 bold), `text-title-1` 28, `text-title-2` 22, `text-title-3` 20, `text-headline` 17 semibold, `text-body` 17,
`text-callout` 16, `text-subhead` 15, `text-footnote` 13, `text-caption` 12 (size + line-height + weight in one class);
utilities `material-bar` (blurred translucent bar, opaque fallback, honours reduced transparency), `hairline-b|t|r`, `tabular` (tabular numbers);
breakpoints `md` 768, `lg` 1024, `side` = `xl` = 1180 (sidebar), `2xl` 1440; motion 200 / 280 ms, `ease-ios`; animations `animate-sheet-up`,
`animate-pop-in`, `animate-fade-in`, `animate-toast-in`, `animate-shimmer`. All animation and transition is disabled under `prefers-reduced-motion`.
Global `:focus-visible` ring: 2px `--accent`, 2px offset. Body font: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif`, 17px. Geist removed.

### Contrast (computed, WCAG 2.1 relative luminance; script kept in the scratchpad)
Text pairs, light / dark (all >= 4.5:1):
- label-2 on bg 6.15 / 9.50 · on surface 6.86 / 7.69 · on surface-2 6.15 / 6.30 · on fill 5.46 / 5.13 · on bar 6.52 / 8.17
- accent-text on bg 4.86 / 8.00 · on surface 5.42 / 6.48 · on surface-2 4.86 / 5.31 · on accent-bg 4.80 / 5.51 · on accent-bg-hover 4.61 / 4.71
- white on accent-solid 4.70 · on accent-solid-hover 5.93 · on red-solid 5.38 · on red-solid-hover 6.89
- status text on its tint: green 5.93 / 7.73 · orange 5.96 / 7.68 · red 5.73 / 5.95 · yellow 6.84 / 9.08 · purple 5.95 / 6.82 · gray 7.24 / 7.46 (each also >= 4.5 on surface, surface-2 and bg)
- UI (>= 3:1): accent on bg / surface, control-border on surface / bg, green-solid and switch-off track on surface.
- Below 3:1 on purpose, never used for text or as the only cue: `--label-3`, base `--green`, base `--orange`. Disabled controls (45% opacity) are exempt.
- Lowest passing pair: accent-text on accent-bg-hover in light (4.61). Do not darken that tint.

## 5. Primitive cheat-sheet (`import { ... } from "@/components/ui"`)

All typed; interactive ones are client components and work when imported into server components. Touch targets >= 44px (small variants extend the hit area invisibly).
See them live at **`/design`**.

| Component | Props (defaults) |
|---|---|
| `Button` | `variant?: "filled" \| "tinted" \| "plain" \| "gray" \| "destructive" \| "plainDestructive"` (filled), `size?: "sm" \| "md" \| "lg"` (md), `loading?`, `fullWidth?`, `leading?`, `trailing?`, `disabled?`, `href?` (renders a link; `/...` uses next/link), + button attrs. `type` defaults to `"button"`: pass `type="submit"` in forms. |
| `buttonClasses({variant,size,fullWidth,disabled,className})` | same look as a class string for non-button elements |
| `IconButton` | `icon: IconName`, `"aria-label": string` (required), `variant?: "plain" \| "gray" \| "tinted" \| "filled"`, `size?: "sm" \| "md"`, `iconSize?` |
| `SegmentedControl<T extends string \| number>` | `options: {value:T; label; ariaLabel?; disabled?}[]`, `value: T`, `onChange(value:T)`, `aria-label` or `aria-labelledby`, `fullWidth?`, `size?: "sm" \| "md"`, `disabled?` |
| `GroupedList` | `header?`, `footer?`, `headerAction?`, `aria-label?`, `asList?` (true: children must be `<li>` / `ListRow`), `children` |
| `ListRow` | `title`, `subtitle?`, `leading?`, `trailing?`, `chevron?` (auto for href), `onClick?`, `href?`, `selected?`, `destructive?`, `disabled?`, `children?`, `aria-label?`. Renders `<li>`. Do not put buttons/switches in `trailing` of a row that itself has `onClick`/`href`. |
| `Card` | `padding?: "none" \| "sm" \| "md" \| "lg"` (md), `href?` (whole card is a link), `as?: "div" \| "section" \| "article" \| "li"`, `flat?` |
| `Sheet` | `open`, `onClose`, `title`, `description?`, `footer?`, `size?: "sm" \| "md" \| "lg"` (420 / 560 / 760px), `dismissible?` (true), `initialFocusRef?`, `closeLabel?`, `children`. Bottom sheet < 768px, centred >= 768px. Children unmount when closed. Initial focus: `initialFocusRef`, else an element with `data-autofocus`, else the sheet itself. |
| `ConfirmDialog` | `open`, `onClose`, `onConfirm`, `title`, `description?`, `confirmLabel?` ("Confirm"), `cancelLabel?` ("Cancel"), `destructive?`, `loading?`, `children?`. `role="alertdialog"`, Cancel focused first, can sit on top of a Sheet. Does not close itself on confirm. |
| `Badge` | `tone?: "neutral" \| "blue" \| "green" \| "orange" \| "red" \| "yellow" \| "purple"`, `size?: "sm" \| "md"`, `leading?` |
| `StatusPill` | `kind: StatusKind`, `label?` (override text), `size?: "sm" \| "md"`. Kinds: booked, confirmed, arrived, seated, finished, cancelled, no_show, late, waiting, notified, left, open, reserved_soon, over_time, held, inactive. |
| `STATUS_META` / `statusMeta(kind)` | `{ label, tone, icon }` so the floor view can match pill colours: open=green, reserved_soon=orange, seated=blue, over_time=red, held=purple, inactive=neutral; booked=neutral, confirmed=green, arrived=purple, finished/cancelled/left=neutral, no_show=red, late=orange, waiting=yellow, notified=purple. `toneClasses[tone]` gives the bg + text classes. |
| `TextField` | input attrs + `label?`, `hint?`, `error?`, `optional?`, `hideLabel?`, `leading?`, `fieldClassName?`. With `label` it wraps itself in a `Field`. |
| `TextArea` | textarea attrs + `label?`, `hint?`, `error?`, `optional?`, `hideLabel?` |
| `Select` (native) | select attrs + `label?`, `hint?`, `error?`, `options?: {value,label,disabled?}[]`, `placeholder?` (or `<option>` children) |
| `Field` / `FormRow` | `label`, `hint?`, `error?`, `required?`, `optional?`, `htmlFor?`, `layout?: "stack" \| "row"`, `hideLabel?`, `children`. Wires `id`, `aria-describedby`, `aria-invalid`, `required` into TextField / TextArea / Select children; custom controls call `useFieldControl(props)`. `FormRow` = label left, control right. |
| `Checkbox` | input attrs + `label` (required), `description?`, `error?` |
| `Switch` | `checked`, `onChange(checked:boolean)`, `label?`, `description?` (or `aria-label`), `disabled?`. `role="switch"`. |
| `Stepper` | `value`, `onChange(n)`, `label: string` (required, used for accessible names), `min?` (1), `max?` (99), `step?` (1), `formatValue?`, `size?: "md" \| "lg"`, `disabled?` |
| `ToastProvider`, `useToast()` | Provider is already in the root layout. `const toast = useToast(); toast({ title, description?, tone?: "info" \| "success" \| "warning" \| "error", action?: { label, onClick }, duration? })`; shortcuts `toast.success(title, description?)`, `.error`, `.info`, `.warning`, `.dismiss(id)`. `const { toast } = useToast()` also works. Errors are assertive, others polite; 5 s auto-dismiss (8 s for errors / actions), paused on hover / focus; max 3 visible. |
| `NavBar` | `title`, `subtitle?`, `leading?`, `trailing?`, `large?` (true), `sticky?` (true), `titleAs?: "h1" \| "h2"`, `children?` |
| `LocationSwitcher` (presentational) | `locations: {id; name; isMock?}[]`, `value`, `onChange(id)`, `label?` ("Location"), `showLabel?`, `fullWidth?`, `showMockBadge?`, `disabled?`. Styled native select; mock locations read "Name (mock)". |
| `EmptyState` | `title`, `icon?`, `body?`, `action?`, `compact?`, `titleAs?: "h1" \| "h2" \| "h3" \| "p"` (h2) |
| `Banner` | `tone?: "info" \| "success" \| "warning" \| "error" \| "mock"`, `title?`, `children?`, `action?`, `onDismiss?`, `icon?` |
| `MockBadge` | `children?` ("Mock") |
| `Spinner` | `size?` (20), `label?` ("Loading"; pass `null` if a parent announces it) |
| `Skeleton` | `width?`, `height?`, `shape?: "text" \| "block" \| "circle"` (decorative; add an sr-only status) |
| `Icon` | `name: IconName`, `size?` (20), `label?` (omit = decorative). Names: chevron-right/left/down/up, plus, minus, check, x, clock, users, user, calendar, phone, table, bell, gear, map-pin, card, message, alert, sparkle, refresh, more, search, info, check-circle, x-circle, home, list, lock, external, trash, edit, flask. `iconNames` lists them. |
| `VisuallyHidden`, `SkipLink` | sr-only text; `SkipLink({ targetId? = "main" })` |
| `controlClasses` | class string for input-like custom controls |

Helpers: `import { cn, useMediaQuery, mediaQueries, getFocusable, trapTabKey } from "@/lib/ui"`.
**`cn()` joins classes; it does not resolve Tailwind conflicts.** Do not pass a `className` that fights a class the primitive already sets
(e.g. `hidden` on something that sets `inline-flex`): wrap it instead. This bit me once (duplicate wordmark) and is the main gotcha.

Shells: `import { StaffShell, GuestShell, PageHeader, PageBody, MockRibbon, Wordmark } from "@/components/shell"`.
- `StaffShell({ children })`: mock ribbon; one bar that is a sticky **sidebar at >= 1180px** and a **top bar below**, plus a bottom tab bar below 1180px
  (Host, Admin, Demo, Book). Mounts `LocationSwitcherConnected`, `DemoClockChip`, `OpsTicker` exactly once each. Provides `SkipLink` and `<main id="main">`.
- Staff pages should start with `<PageHeader title subtitle? eyebrow? actions?>` (renders the `<h1>`) then `<PageBody width?: "narrow" | "wide" | "full">`.
- `GuestShell({ children })`: ribbon "Demo · no real booking or payment", text wordmark, 560px column, `<main id="main">`, footer. Guest pages render their own `<h1>`.
- Root layout: `lang="en"`, metadata (noindex), viewport without zoom lock, `ToastProvider`.

## 6. Files

Created (all under `web/`): `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`, `vitest.setup.ts`, `.gitignore`;
`src/app/{layout.tsx,globals.css,page.tsx,not-found.tsx,error.tsx,icon.svg}`, `src/app/design/{page.tsx,Gallery.tsx}`;
`src/components/ui/*` (30 primitives + `ModalBase`, `buttonClasses`, `controlClasses`, `index.ts`, `__tests__/` x5);
`src/components/shell/{StaffShell,StaffNav,GuestShell,PageHeader,MockRibbon,Wordmark}.tsx`, `index.ts`; `src/lib/ui/{cn,useMediaQuery,focus,index}.ts`.
Removed from the template: Geist fonts, Vercel/Next SVGs and favicon (replaced by a neutral `icon.svg`).
`web/README.md` and `web/AGENTS.md` are the untouched create-next-app files (README belongs to feat-ops).

Stubs (first line `// STUB created by core-ui - owned by <owner>`):
- `src/components/shell/LocationSwitcherConnected.tsx` (core-domain): static "Shijiri Demo", no props.
- `src/features/waitlist/index.tsx` (feat-waitlist): `WaitlistPanel`, `WalkInButton`, `GuestProfileSheet`, `GuestTags`.
- `src/features/ops/index.tsx` (feat-ops): `AlertsCenter`, `DemoClockChip`, `OpsTicker` (all return null).
- `layout.tsx` + `page.tsx` for `src/app/book`, `r/[token]`, `w/[token]` (GuestShell) and `host`, `admin`, `ops` (StaffShell).

## 7. How to try it

```
cd /home/user/ReservationsByShijiri/web
NEXT_DIST_DIR=.next-<label> node node_modules/.bin/next dev -p <port> & echo $!
# /  /design  /book  /host  /admin  /ops  /r/anything  /w/anything
npm run lint && npm run typecheck && npm test
```

## 8. Tests

`src/components/ui/__tests__/`: SegmentedControl (radiogroup, roving tabindex, arrows / Home / End, disabled skip), Sheet (label / description, focus on open,
Tab trap both ways, focus pulled back, Esc, backdrop, non-dismissible, scroll lock, stacked ConfirmDialog, focus return), Stepper (bounds, clamp, names, live value),
Toast (both live regions, polite vs assertive, auto-dismiss, pause, action, no-provider fallback), Field (label / hint / error wiring for TextField, TextArea, Select, Checkbox, Switch).
35 tests, about 1.5 s.

## 9. Known issues / limits

- Palette conflict with DESIGN.md is unresolved (section 1). Host dark-by-default and a manual theme toggle are not implemented.
- Sheets and toasts have an enter animation only (no exit animation).
- `LocationSwitcher` is a styled native select; the open list looks like the OS control.
- The stubbed `DemoClockChip` returns null; when feat-ops fills it, it sits right of the location switcher in the top bar (keep it under about 150px wide so a 390px phone fits) and at the bottom of the sidebar.
- Sheet focus trap is JS-based (`aria-modal`, no `inert` on the background). Tested in jsdom and by hand in Chromium, not with a real screen reader.
- Not verified in Safari / on a real iPad; Chromium only.
- `Skeleton` and `Spinner` stop animating under reduced motion (by design).

## 10. Requests for others

- **Boss**: decide section 1 (keep system blue, or switch token values to DESIGN.md's palette). Update BOSS_PLAN: vitest config is `.mts`; testers' distDir labels `.next-test-1..5`; there is no postcss config.
- **Boss / orchestrator**: some commits by the design agents swept my half-written `web/` files in (`git add -A`). Nothing lost, but the history attributes them oddly.
- **core-domain**: replace the body of `LocationSwitcherConnected` only (keep the name, no props). Pass `locations` with `isMock`.
- **feat-ops**: `DemoClockChip` must render a compact chip (see above); `OpsTicker` stays invisible.
- **feat-host**: use `statusMeta()` / `toneClasses` for table colours so the floor matches the pills.
- **All feature agents**: read section 2 ("this Next version") and the `cn()` gotcha before writing code.
