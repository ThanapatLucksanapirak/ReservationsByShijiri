# Why the current app reads as "AI-generated": an audit

Written 2026-12-11 in answer to the owner's note: "It looks good for a draft but it feels off, not polished, too generic. The main thing is it feels AI."

Scope: the 16 screenshots in `docs/screenshots/`, `web/src/app/globals.css`, `DESIGN.md`, `PRODUCT.md` and the primitives in `web/src/components/ui/`. I checked them against the taste skill (`.claude/skills/design-taste-frontend/SKILL.md`, `references/copy-tells.md`, `system.md`, `layout-v4.md`, `cards.md`, `icons.md`, `motion.md`), the impeccable skill (`reference/craft-floor.md`, `operate.md`, `new-work.md`, `quieter.md`) and current writing on "AI slop" and "vibe-coded" UI. Sources are listed at the end.

Network note: the sandbox can't open dev.to, uxdesign.cc, world.hey.com, gigazine.net or mintlify.com. Points from those pages are marked **(from search, unverified)**. One reference page did open (the Refero anti-slop list on raw.githubusercontent.com) and is marked **[fetched]**.

---

## 0. Diagnosis in one paragraph

Each screen is correct on its own: contrast, hit areas, focus and states all pass. Together they make the *median* app. The accent is Tailwind-indigo, the type is the system font at bold weights, every surface has the same soft radius on a grey tile, a Lucide-style line icon sits in a tinted square, eyebrows are in tracked capitals, there's a rainbow of status pills, and the copy uses stock phrases ("A calm place…", "You're all set", "We look forward to welcoming you"). Nothing in it says *tasting-menu restaurant* or *Shijiri*. The writing below agrees that the look comes from defaults nobody overrode, not from AI as such: "slop comes from nobody making the decisions" (from search, unverified). DESIGN.md even specifies a signature that would have set the app apart, the **service line** (DESIGN.md §Components, "Service line (signature component)"), but no guest screenshot shows it. The guest flow ships a generic grid of chips instead.

---

## 1. Ranked tells (worst first)

Each tell lists what it is, where it shows, why it reads as AI or generic, and the fix.

### 1. The accent is "AI indigo", and the whole palette sits in one hue
- **Where:** every primary button, link, selected date and time chip, nav highlight (01–08, 13–16). `globals.css` `--accent: #3B4BC8`, dark `--accent: #8592FF`, `--accent-tint: #E7E9F8`, `--brand-accent: #1F2340`.
- **Evidence:** I measured these in OKLCH. `#3B4BC8` has hue 271°, `#8592FF` 276°, and `#1F2340` (the "brand" ink) 276°. Tailwind's `indigo-500 #6366F1` and `indigo-600 #4F46E5` are both 277°. Dark mode's `#8592FF` is close to Tailwind `indigo-400`. The taste skill bans anything from 270° to 330° outright ("Never violet or lavender… turned to 255 (blue) or 345 (rose)", `system.md` §Colour), and the app sits inside that band. Refero's list: "NEVER use indigo/violet unless the brand explicitly requires it" [fetched]. Several 2026 write-ups trace the AI look to Tailwind's indigo default (from search, unverified).
- **Why it reads AI:** indigo is the single most recognisable vibe-coded colour. Using it for the "brand" ink as well means even the wordmark is indigo-tinted.
- **Fix:** take the accent out of the 265–300° band. Until the owner's brand arrives, use a near-black warm ink as the primary action colour (the filled button is ink, its label paper-white). Keep colour for **state** only. If an accent is needed, derive one from the restaurant's material world (lacquer, ember, moss, tea), not from blue-violet. Rename the "Evening ink" token and give it a reason written down.

### 2. The home and launcher screen is the canonical AI landing template
- **Where:** `01-home.png`, `web/src/app/page.tsx`.
- **What:** three equal cards in a row, each with a line icon in a tinted rounded square, an UPPERCASE eyebrow ("GUESTS / HOSTS / OWNERS & MANAGERS"), a bold title, a two-line description and "Open ›". Then another eyebrow ("FOR THE DEMO") over a grouped list, then a disclaimer line.
- **Why it reads AI:** one write-up names "three feature cards in a row with rounded corners and lucide icons" as the stock shadcn/Tailwind layout (from search, unverified). Impeccable's craft floor refuses "same-size icon+heading+text card grids as page structure" and bans "Kicker or eyebrow above a heading… delete the label". The taste skill: "never tracked capitals" (`system.md` §Type) and lists eyebrows as a section-template tell (`copy-tells.md`, copy-eyebrows).
- **Fix:** this page is staff and demo plumbing, not a product surface. Make it a plain, dense index: the restaurant wordmark, then three rows (Book, Host stand, Settings) with a one-line purpose each. No icon tiles, no eyebrows. Better still, open straight into the host stand or the guest flow and put the demo index behind the demo ribbon.

### 3. The type is the system font at Apple sizes and bold weights, with no voice
- **Where:** everywhere. `--font-ui: -apple-system…`, `--font-brand-display: var(--font-ui)`. Large titles are 34–40px at weight 600–700 ("Choose a date and time", "Your details", "You're all set, Aiko.", "Locations", "Floor & tables"). Badge and button labels are all `font-semibold`.
- **Why it reads AI:** the system stack renders as SF Pro on a Mac and as Inter-like grotesques elsewhere, and Inter is "the single most-used font in AI-generated UIs" (from search, unverified). One guide calls changing the typeface "the single highest-leverage move against slop" (Canatselis, from search, unverified). Bold-and-big is the default iOS "Large Title" look, so the guest flow looks like a Settings screen, not an evening out. The taste skill: headlines "never bold-and-big… never 700" (`layout-v4.md` §5). Impeccable: product UI can use a system sans, but a brand voice needs a sourced face ("System display faces… as an own-world display voice… is a failure").
- **Fix:** keep a well-tuned UI sans for Operate (host and admin). Impeccable allows that, and it suits an iPad host stand. On the **guest** side, fill the `--font-brand-display` slot now with a licensed display face that has a point of view, used only for page titles and the wordmark at 400–500, with tighter tracking and size carrying the hierarchy. Drop title weights from 700 to 500–600 everywhere. Use tabular numerals for times (already tokenised; keep it). This doesn't invent a logo: it's the typeface slot DESIGN.md already provides.

### 4. Grey tile on white, and grey tile inside grey tile
- **Where:** guest flow (02–08, 16). The Guests stepper sits in a grey box, the date chips are grey, the time chips are grey, the policy checkbox sits in a grey box, and the Card section is a grey box holding another grey "Test card" box (05, two levels of grey). Confirmation and manage (06, 07) use a grey grouped list. The waitlist card (08) is grey with a grey icon circle and a grey address card. Tokens: `--bg-inset #F2F2F6`, `--fill #EBEBEF`, `[data-mode="guest"] --group-bg: var(--bg-inset)`.
- **Why it reads AI:** this is iOS Settings chrome dropped onto a hospitality flow, and everything becomes a soft rounded rectangle. Refero: "Default is NO cards" [fetched]. Impeccable: "soft-shadowed rounded rectangles standing in for content" and "nested cards are always wrong". The taste skill: "never text in a box in a box" (`system.md`), "Two levels, never three" (`cards.md`).
- **Fix:** put the guest flow on one ground with hairline rules and whitespace, not fills. Draw the time choices on the service line (tell 6), with available moments as marks and the chosen one as an ink pin. The policy becomes a plain paragraph with an inline checkbox. Payment becomes a single bordered field (the real Square card field later), never a box in a box. Keep at most one inset group per screen (the confirmation summary).

### 5. Everything has the same soft radius, and pills are everywhere
- **Where:** radii 6/10/12/16/22/full (`globals.css` `--radius-*`). Pills: location switcher, status badges ("Booked", "Table ready", "Active", "Here 1 h 22 m", "Card hold · mock", "Shellfish allergy", "Birthday", "Regular", "VIP"), tag rows under each guest in the host list (09–12), the "Live" dot, the "Demo time" capsule with a dashed border, "Mock" and "Demo" chips with dashed borders. Patio tables are drawn as stadium pills, not circles or rounds (09, 10).
- **Why it reads AI:** "the same rounded-2xl corners on everything" (Sailop, from search, unverified). "Same padding, same radius, same card height across the whole screen" (from search, unverified). With no shape vocabulary, nothing reads as more important than anything else.
- **Fix:** two radii at most: a small one (4–6px) for controls and cards, and full round only for the actual round tables and the avatar or count dot. Show status as text plus a small glyph or a colour edge on the table shape, not as a pill. In the host list, turn the tag rows into one quiet line of text ("2 · T4 · 90 min late · card on file"), with only the true alerts (allergy, VIP) marked. Draw round tables as circles at their real seat count.

### 6. The signature in DESIGN.md never shipped; a generic chip grid took its place
- **Where:** `02-book-step1`, `03`, `16`. DESIGN.md §Components describes the "Service line (signature component)… it is how both audiences see 'the evening'". The guest flow shows grey date tiles ("TODAY 11 Dec / SAT 12…") and a three-column grid of identical time chips.
- **Why it reads AI:** a date carousel above a chip grid is the default booking pattern in every template. The one idea specific to this product, a tasting-menu evening with a shape, is missing from the screen where guests meet the brand.
- **Fix:** build the service line on the guest side. It's a single horizontal evening, roughly 5pm to close, with the seatings this restaurant actually offers marked on it (tasting-menu rooms often run fixed seatings, not 15-minute slots), the chosen seating pinned, and the length of the evening ("about 2½ hours") drawn as a span. Reuse the same component in the host timeline (11) so both sides share one visual idea.

### 7. Stock copy: virtue words, "You're all set", and talking about itself
- **Where and what:**
  - `01`: "A calm place to take bookings…". The taste skill bans "calm" as a virtue word (`copy-tells.md` copy-virtue: "A page never calls itself honest").
  - `06`: "You're all set, Aiko." (`features/booking/text.ts:125`) plus "We look forward to welcoming you." Both are stock confirmation lines. PRODUCT.md's own voice example is better and more specific: "Your table is set for Friday, Aiko."
  - `02`: "Choose a date and time" then "Choose your party and a time…": the same verb in two lines. "Your table is yours for about 2 hours" says "your" twice.
  - `04`: "So we can prepare for your visit." is a generic justification line.
  - `14`: "Draw the room the way your hosts see it." `12`: "Tables update live." `15`: "Move the clock, watch the time rules, read the mock messages, reset." These process sentences explain the UI ("Process talk", `copy-tells.md`).
  - `01`: the Design gallery uses a **sparkles** icon and "Every building block of the interface in one place."
- **Why it reads AI:** the "house voice" meta tell: "warm, wry, modest, a little literary, for every client" (`copy-tells.md`). Generic warmth stands in for specific facts.
- **Fix:** write from facts. Confirmation: "Friday at 8:15, Aiko. A table for two at Shijiri [location]." Then the facts the guest needs (address, arrival note, the menu's length, the policy) and no sign-off. Step 1: "When would you like to come?" with a one-line fact ("Dinner is about 2½ hours."). Delete self-description from staff screens. Keep the guest's name but use it once per screen at most. Remove the sparkle icon.

### 8. Every row gets a generic line icon, and one glyph means two things
- **Where:** `Icon.tsx`, a hand-drawn Lucide-style set (24px grid, 1.75 stroke). On the confirmation and manage screens (06, 07) every detail row has a leading icon (calendar, people, pin, list, card). Home tiles (01), admin nav (13–15), the waitlist bell in a circle (08), the "Select a table" empty state (14). The **sun** glyph is the Admin and Settings icon (01, 10, 13) *and* the theme toggle (09–11), and both are visible in the same header. Sparkles stand for "Design gallery" and for "Birthday"/"Anniversary" (10, 11).
- **Why it reads AI:** "Claude Code output repeatedly used the same few Lucide icons, such as zap, shield-check, and sparkles" (from search, unverified). An icon on every row adds noise without meaning. The icon-in-tinted-tile and icon-in-circle-above-a-heading are stock empty-state and feature patterns (impeccable new-work: "generic icon tiles… the gap wearing chrome").
- **Fix:** keep icons only where they speed recognition at the host stand (status glyphs, allergy, VIP) and on icon-only buttons. Drop them from guest detail rows, where the labels carry it. Admin uses a gear or plain text. The theme toggle moves into a menu. The birthday mark becomes a word or a specific small glyph, not sparkles.

### 9. Rainbow status colours: 11 hues on one host screen
- **Where:** `09–12`. Tokens in `globals.css`: available green, reserved-soon amber, seated blue, over-turn red, check-dropped purple, blocked grey, waitlist slate, notified teal, late orange, VIP gold, allergy pink. The floor shows dashed amber, solid blue, green, red-filled, pink and teal at once, and the right-hand list adds orange, blue, pink, green and indigo pills.
- **Why it reads AI:** it's a Tailwind palette walked hue by hue, one per state, with no hierarchy. DESIGN.md's own "Quiet Status Rule" says an over-turn table should be "the loudest thing in the room". Today it competes with ten other colours. Impeccable operate: "Heavy color or full-saturation accents on inactive states."
- **Fix:** keep a neutral floor. *Open*, *seated* and *upcoming* should differ by fill, outline and type, with no hue. Spend colour on exceptions only: late/no-show (one warm), over-turn (one red), allergy (one marker). Drop the separate gold, teal, purple, orange and pink families, and drop the dashed borders except for "held".

### 10. Equal weight everywhere
- **Where:** host list (09–11). Every row has a tinted "Arrived" button the same size as the filled "Seat". "+ Reservation" (tinted) sits beside "+ Walk-in" (filled), so there are two primaries. In demo alerts (15) each card has three buttons (tinted, filled, text) of similar weight. Home (01) has three identical cards. Badges, buttons and names are all semibold.
- **Why it reads AI:** "AI defaults to making everything equally prominent, which destroys hierarchy" (impeccable, from search, unverified; impeccable `quieter.md`: "a grid of identical cards").
- **Fix:** each view gets one filled action. In the host list, show the next likely action as a quiet text button and put the rest behind the row tap. The top bar gets one primary ("Walk-in", the frequent and urgent one) and a plain "New reservation". Use three type weights at most: 400 body, 500 labels and names, 600 for the one title.

### 11. Too much demo scaffolding
- **Where:** the ribbon ("Demo · mock data · nothing is saved") on every screen, plus "Mock" or "Demo" dashed chips, "(mock)" in the location name, "(mock address)", "Card hold · mock" on every host row, "Test mode", "Demo – Square is not connected…" repeated (05, 06, 07), footer "Shijiri Reservations · demo build with mock data." The confirmation screen alone carries five demo markers.
- **Why it reads generic:** the product's own words are crowded out by disclaimers, so it reads as a prototype rather than a crafted product, which is the owner's "draft" feeling.
- **Fix:** one ribbon only, and it stays. Strip every inline "(mock)", "· mock" and dashed chip, and use believable demo content instead (no real seller data). Payment shows the test card once, on the card step.

### 12. A decorative short hairline under every guest title
- **Where:** `features/booking/parts.tsx:43`, `Confirmation.tsx:91`, `ManageReservation.tsx:223`, `GuestWaitlistStatus.tsx:259`: `h-px w-8 bg-brand-accent opacity-60` (02, 04, 06, 07, 08).
- **Why it reads AI:** it's a flourish with no meaning, repeated as a house motif, like the "editorial hairline" family impeccable flags as a saturated AI look (`new-work.md`).
- **Fix:** remove it. If the brand needs a recurring mark, make it the service line or the owner's own mark when it arrives.

### 13. No imagery, texture or sense of place
- **Where:** every guest screen. There's no restaurant name beyond "Shijiri Demo", no room, no menu, no photograph, no material.
- **Why it reads generic:** the taste skill treats a restaurant as a "place" whose pages lead with photographs. Impeccable: "Author the assets; never substitute chrome." DESIGN.md deliberately refused food photography "we don't have". That's honest, but nothing replaced it, so what's left is the template.
- **Fix:** add brand slots now and fill them later, never invented: one location image slot at the top of step 1 (an honest fixed-ratio placeholder with the location name set in the display face until photos arrive), the location's real name and neighbourhood, and the experience's name, length and price per guest when the owner supplies them. A subtle paper or tone ground is allowed only if it comes from the owner's material world.

### 14. Frosted bars with text showing through
- **Where:** `05`. The policy text ("today. If you canc… before your reservation") shows through the translucent top bar behind "Shijiri". Tokens: `--bar-bg: rgba(249,249,251,.78)`.
- **Why it reads AI:** "Glass and blur as decoration" (impeccable craft floor) and "the same backdrop-blur nav" (Sailop, from search, unverified). Here it also looks broken.
- **Fix:** use an opaque bar with a 1px hairline (taste skill `system.md` §Nav: "no blur, transparency").

### 15. Dark-first host stand in near-black with neon accents
- **Where:** 09–12, `--bg: #0B0B0D`, with saturated neon-ish status colours and a lavender filled button.
- **Why it reads AI:** impeccable: "near-black with one neon accent and glowing edges" is one of the looks AI interfaces cluster around, and "Light or dark picked by category instead of the physical use scene". DESIGN.md says host defaults to dark by inference, not because the owner asked.
- **Fix:** choose by the scene. A host stand by the door of a candle-lit room may well want dark, but then use a warm charcoal, not blue-black, with desaturated states. Offer light for daytime admin. Also, `10-host-floor-light-tablet.png` is **dark**: the "light" screenshot shows the dark theme, so either the capture is mislabelled or the light theme isn't applied on the host stand. Check which.

### 16. Motion is generic and has no moment
- **Where:** `globals.css` keyframes `pop-in` (scale .97), `sheet-up`, `toast-in`, `shimmer`. `active:scale-[0.98]` on every button, `active:scale-[0.99]` on linked cards.
- **Why it reads generic:** a stock micro-interaction kit with no authored moment ("one authored moment, not scattered effects", impeccable craft floor).
- **Fix:** keep it fast and state-driven for Operate (150–250ms is right). Give the guest flow one moment: the pin moving along the service line when a time is chosen, and the line resolving into the confirmation. Nothing else.

### 17. Toasts stack over the controls
- **Where:** `09`. Two toasts ("3 urgent alerts need you", "P2 released…") cover the search, the location area and part of the bar. The same three alerts also show in the bell badge (4) and in the "Needs you" panel. That's the same information three times.
- **Why it reads unpolished:** templated notification plumbing with no single home for alerts.
- **Fix:** the "Needs you" panel is the single home. Toasts are for confirming an action the user just took, short, and never placed over the top bar.

### 18. Truncation and labels that don't fit
- **Where:** "Clark hasn't arriv…", "Brown hasn't arri…" (09–12) beside a wide "Mark no-show" button. "Card held with Square (test) · Not charged" wraps awkwardly on 06 and 07. The Manage button is cut off on 06.
- **Fix:** write for the space ("Clark · 90 min late"), and size the action buttons to their label.

---

## 2. Functional tells (generic in behaviour, not only looks)

1. **A table-booking flow for a tasting-menu restaurant.** The flow books "a table for 2" in 15-minute slots, like a casual-dining app. Tasting-menu rooms commonly sell set seatings or prepaid experiences. Tock started as a ticketing platform and positions itself on putting "your brand at the forefront" (from search, unverified). Fix: let the location define seatings (for example 5:30 and 8:30) and an experience (name, length, price per guest, deposit or prepay rule), and show those instead of a slot grid. Ask the owner which model each location uses. Don't assume.
2. **The summary bar is inconsistent:** step 2 shows "Fri, Dec 11 · 8:15 PM · 2 guests", step 3 shows "8:15 PM · 2 guests" (03 vs 05). Show the same summary on every step.
3. **Within-24h policy shock on step 3:** the guest learns the fee already applies only at the last step (05). Show the cancellation window next to the chosen time on step 1.
4. **The combined table shows as two bookings:** "8:00 Reyes · 5" appears on T5 and T6 as separate bars (11). Draw it as one bracketed booking across both rows.
5. **Contradictory row state:** Mason Clark is "90 min late" with a tinted "Arrived" button while the alert above says "Mark no-show" (09). Put the likely action first, based on lateness.
6. **Admin locations is almost empty** (13): one card on a 2420px canvas. Use a tighter content width, or show the location's tonight at a glance (covers, open seatings) so the page earns its space.
7. **The walk-in modal covers the floor it's meant to inform** (12: "Tap a size to see the best table"). Use a side sheet or inline party-size row so the suggested table stays visible.

---

## 3. What is good and should be kept

- **The structure and IA:** a guest flow in 3 steps, a host stand with Floor / Timeline plus a Needs-you / Upcoming / Waitlist / Seated side panel, and an admin split into Details / Hours / Floor & tables / Turn times / Booking rules / Payments / Staff. This is the right shape.
- **Accessibility:** 44px targets, visible labels, AA contrast tokens with ratios documented in `globals.css`, status never shown by colour alone, keyboard support in the floor editor ("Tab to a table and use the arrow keys"), keys 1–8 in walk-in, the skip link.
- **The host timeline (11),** with its now-line, hour grid and hatched over-turn, is the strongest screen. Make it the basis of the service line.
- **The floor editor (14):** real zones, table sizes, combinations, a seat count. It's functionally solid.
- **Honest money copy:** "If the fee applies, it would be $50 for 2 guests ($25 per guest). You won't be charged today." This is specific and clear, the voice to aim for.
- **The sticky booking summary and single primary CTA** in the guest flow (keep, make consistent).
- **Tabular numerals, the 4px spacing scale, and light/dark token parity.**
- **The brand-layer slots** (`--font-brand-display`, `--brand-accent`, BrandMark with a live-text wordmark and no invented logo). Keep the rule; *use* the slots.
- **Demo clock and time rules (15):** invaluable for showing the owner the system. Keep it, just behind the ribbon.

---

## 4. Order of work (largest change in feel per effort)

1. Replace the indigo palette (tell 1), recolour states (9), one primary per view (10).
2. Guest typography: fill the display face slot, drop weights (3). Remove the hairline (12), eyebrows (2) and sparkles (8).
3. De-tile the guest flow (4, 5) and build the service line (6).
4. Rewrite copy from facts (7) and strip the demo noise (11).
5. Opaque bars (14), alert consolidation (17), truncation (18), host theme decision (15).
6. Functional: seatings and experiences (§2.1), then the smaller flow fixes in §2.

---

## Sources

Fetched:
- Refero anti-AI-slop reference: https://raw.githubusercontent.com/referodesign/refero_skill/f78b4eccf112d7a179b92afeafdd7e8684560ac2/references/anti-ai-slop.md

From search, unverified (the pages couldn't be fetched from this sandbox):
- Why every AI-built website looks the same: blame Tailwind's indigo-500: https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p
- How to fix the AI-generated look in your frontend: https://dev.to/alanwest/how-to-fix-the-ai-generated-look-in-your-frontend-1ahh
- Spot the slop: a UI designer's guide to fixing AI defaults (K. Canatselis, 2026): https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c
- Is your website AI slop? How to tell, and how to fix it: https://dev.to/laurilllll/is-your-website-ai-slop-how-to-tell-and-how-to-fix-it-1fn5
- 3 UI slop patterns: purple gradients, Inter fonts, uniform cards: https://dev.to/kenimo49/3-ui-slop-patterns-in-ai-ui-generators-purple-gradients-inter-fonts-uniform-cards-11l6
- Sailop, AI slop definitive guide 2026: https://sailop.com/blog/ai-slop-definitive-guide-2026
- Sailop, AI slop encyclopedia: https://www.sailop.com/blog/ai-slop-encyclopedia
- Foundey, AI slop in UX design: https://foundey.com/blog/ai-slop-in-ux-design
- AI design isn't ugly, it's fluent: https://uxdesign.cc/ai-design-isnt-ugly-it-s-fluent-and-that-s-the-problem-131b2f4eb78c
- Built In, AI makes bad design look good enough: https://builtin.com/articles/ai-design-slop-era
- Tock app listing and Skift coverage (Tock's origin as ticketing, brand-forward booking): https://apps.apple.com/us/app/tock/id1369347408, https://skift.com/2018/05/24/tock-releases-a-dedicated-app-for-booking-reservations

Local references: taste skill (`SKILL.md`, `references/system.md`, `layout-v4.md`, `copy-tells.md`, `cards.md`, `icons.md`, `motion.md`) and impeccable (`reference/craft-floor.md`, `operate.md`, `new-work.md`, `quieter.md`).
