# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Guests** (primary, guest-facing): diners booking a **fine-dining / tasting-menu** experience, often for a special occasion, mostly on a phone after clicking "Book" on the restaurant's website. Their job: find an available time at the right location for their party, understand the card-hold or deposit policy, and leave confident the table is theirs.
- **Hosts** (primary, operator-facing): front-of-house staff at the host stand, on an **iPad-size tablet**, during busy service. Their job: see the floor at a glance, seat reservations and walk-ins quickly, run the waitlist, and see guest notes (VIP, allergies, occasions) before the guest reaches the stand.
- **Owners / managers** (secondary): on a **laptop**, configuring locations (hours, table layout, turn times, deposit rules) and approving no-show fees.

## Product Purpose
A reservation, walk-in and waitlist system owned by the restaurant group, combining OpenTable's operator depth (shifts, pacing, turn times, smart table assignment, policies) with Yelp's walk-in waitlist. Success: every seat sold without double-booking, fewer no-shows, hosts faster at the stand, and guest data owned by the restaurant with no per-cover fees.

## Positioning
Built for one small fine-dining group rather than a marketplace: the restaurant owns every guest relationship, pays no per-cover fees, and runs it on its own server. Walk-ins and reservations share one table inventory, so wait quotes are honest. Smart assignment is tuned for long (2–4 hour) tasting-menu turns.

## Operating Context
- Small group of **2–5 locations** (one mock location in Phase 1), **~30 seats each**, **2–4 hour turns** (configurable per location), advance reservations plus walk-ins/waitlist.
- Guests reach the booking page from the restaurant website via Cloudflare Tunnel to the group's Debian server.
- **Square POS** in the restaurant; Square also handles card holds and deposits (mocked in Phase 1).
- Host stand: tablet in a dim, busy dining-room environment; managers: laptop in the office.
- Phase 1 is a clickable app on mock, in-memory data (see docs/PLAN.md).

## Capabilities and Constraints
- Next.js + TypeScript + Tailwind (Phase 1); Supabase self-hosted later. See docs/PLAN.md and docs/FEATURES.md.
- Every operational record is scoped by `location_id`; there's a guest location picker and a staff location switcher; no enterprise chain features.
- Payments and SMS/email are mock in Phase 1; card numbers are never typed into our own fields.
- Terminology: "reservation", "walk-in", "waitlist", "party", "covers", "turn time", "card hold", "deposit", "seat", "no-show".

## Brand Commitments
- Name: **Shijiri**.
- **Existing website and logo must be matched** on guest-facing pages. **Assets not yet provided** (URL/files pending from owner), so keep a brand layer (logo slot, brand accent, brand display type) that can be swapped in without touching layouts. Do not invent a logo.
- Owner direction (binding): **Apple-like simplicity**: calm, uncluttered, precise; consistent color, type and spacing across all surfaces.
- **Voice:** polished and minimal, with a hint of warmth and personal touch. Short, calm, precise sentences that occasionally address the guest by name (e.g. "Your table is set for Friday, Aiko.").

## Evidence on Hand
- Planning and research: docs/PLAN.md, docs/FEATURES.md, docs/SALES_FEATURES.md, docs/research/ (01–10).
- No real photography, testimonials, menus or prices are on hand. Do not fabricate them; use clearly labelled placeholders.

## Product Principles
1. **The host is in a rush.** The most frequent actions (seat, add walk-in, notify) are one tap away and readable at arm's length.
2. **Calm confidence for guests.** Booking a special evening should feel unhurried and certain; policies are stated plainly before any card is involved.
3. **Never double-book, never surprise.** The system only offers what can truly be honoured, and fees are charged only with clear consent and manager approval.
4. **Owned and simple.** Light multi-location, no enterprise bloat; every screen earns its place.

## Accessibility & Inclusion
WCAG 2.1 AA minimum (target 2.2 AA) on the guest booking pages; keyboard and screen-reader support, 44px touch targets, reduced-motion support, and legible status colors in both light and dark host-stand lighting.
