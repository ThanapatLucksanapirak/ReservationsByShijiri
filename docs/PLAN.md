# Build Plan: Reservations by Shijiri

> **No app code yet.** This is the plan we build from. Every decision is anchored to how the business actually runs.
> Research behind it: [`research/`](./research) · Full feature inventory: [`FEATURES.md`](./FEATURES.md) · Sales sheet: [`SALES_FEATURES.md`](./SALES_FEATURES.md)

---

## 1. Our operation (the design anchor)

| Fact | What it means for the system |
|---|---|
| **Small group of 2–5 locations** | Every record carries a `location_id`. Light multi-location only: a location picker for guests and a location switcher for staff. **No enterprise chain features.** |
| **About 30 seats per location** | Roughly 8–12 tables per location. The floor view fits on one tablet screen, and table combining matters (a party of 8 = 2–3 tables pushed together). |
| **2–4 hour table turns** (configurable per location) | Most tables seat only **1–2 times a night**, so every slot is valuable. The availability check must reserve the **whole** turn window, and each period has a "last seating" time. Waitlist quotes are long, so "text me when a table is ready" matters more than standing in line. |
| **Advance reservations + walk-ins/waitlist** | One shared table inventory. Walk-ins only get tables that are free **until the next booking** on them. |
| **Square POS** | **Square handles card holds and deposits** too: one processor, one ledger, deposits redeemed on the bill, no dispute fee. Each of our locations maps to a Square location. |
| **Debian server** at the restaurant, public via **Cloudflare Tunnel** | The app and database run on our own hardware. Guests click **Book** on our website, and Cloudflare routes them to the server. |
| **Host tablet + manager laptop** | One responsive web app, installable to the home screen. No native apps. |

## 2. Recommended stack: simple, modern, self-hosted

| Layer | Choice | Why |
|---|---|---|
| App (guest pages + host/admin dashboard) | **Next.js (App Router) + TypeScript** | One codebase for the guest site, host stand and admin. Server-side code keeps secrets off devices. |
| UI | **Tailwind CSS + shadcn/ui** | Clean, accessible components; looks right on a tablet and a laptop with little effort. |
| Database, staff login, live updates | **Supabase, self-hosted on the Debian server** (Docker) | Same Supabase you'd get in the cloud: Postgres, Auth, **Realtime** (host screens update instantly), Row-Level Security. Data stays on our hardware, with no monthly database fee. |
| Payments: card holds & deposits | **Square** (Web Payments SDK + Cards API + Payments API, Gift Cards for deposits) | Already our POS. Deposits show in Square reporting and get applied on the bill. |
| SMS | **Twilio** (behind a small interface, so we can swap to Telnyx to save money) | Best docs, automatic STOP/HELP handling. |
| Email | **Postmark** | Reliable transactional delivery. Never send mail straight from the Debian box (it would land in spam). |
| Public access | **Cloudflare Tunnel** (`cloudflared`) + **Cloudflare Access** on staff pages | No open router ports; staff screens need a login. |
| Background jobs | A small **worker process** on the same server (systemd), reading an **outbox** table | Sends reminders and texts, runs the time rules (release holds, late alerts), retries after internet blips. |

**Why not hosted Supabase?** It would work, but you have a server. Because the software is identical, moving later is a database copy, not a rewrite.

**Protecting the one server** (it now serves every location):
- UPS battery backup.
- **4G/5G backup internet** that fails over automatically.
- Phone alert if the server or tunnel goes down.
- A Cloudflare-hosted "please call us" page shown to guests if the server is unreachable.
- **Encrypted nightly off-site backups**, with a restore test every quarter.
- Clock sync (NTP) on, and the time zone set per location in the app.

## 3. Multi-location done lightly

**Scoping rule:** everything operational carries `location_id`. Guests are **shared across the group**, so a regular at one spot is recognised at another, and visit history shows which location each visit was at.

```
organization (1)
└── locations (2–5)          name, address, phone, time zone, square_location_id, sms number
    ├── areas                (dining room, bar, patio)
    ├── tables               name, seats min/max, area, combinable, online-bookable
    ├── table_combinations   which tables join, combined seats
    ├── service_periods      days, open/close, last seating, slot interval
    ├── turn_time_rules      party size → minutes (default 120–240)
    ├── booking_rules        booking window, max online party, same-day cutoff
    ├── payment_rules        none / card hold / deposit, by party size or date, amounts, cancel window
    ├── reservations ──┬── reservation_tables (table + time range: the lock)
    │                  └── payment_holds (Square card / payment / gift card IDs only)
    ├── waitlist_entries
    ├── visits               seated → paid → cleared
    └── message_log / outbox
guests (shared across locations) · tags · notes
staff_users ── staff_location_roles (owner: all · manager/host: assigned locations)
audit_log (location_id, who, what, when)
```

**Security:** Supabase Row-Level Security makes staff see only the locations they're assigned to, and the location switcher lists only those. Guests never log in. Their booking goes through server-side code.

**Deliberately not building:** franchise/brand hierarchies, cross-location analytics suites, central call-center tools, per-location billing, location groups and regions. The switcher plus a simple "all locations" list for the owner is enough.

## 4. The four core screens

**A. Guest booking** (on our website → Cloudflare → server)
1. **Pick location** (cards with photo, address, hours; skipped if a location's own link is used)
2. **Date & party size**
3. **Available times**: only slots where a table (or combination) is free for the **full turn time**; nearby alternatives shown if full; "call us" for parties above the online maximum
4. **Details**: name, phone, email, occasion, allergies/dietary, notes; separate SMS consent checkbox
5. **Hold your table (Square)** when the location's payment rule requires it, with clear consent wording (example below)
6. **Confirmation**: add-to-calendar, and a link to change or cancel

> **Card hold example:** *"To hold your table we securely save your card with Square. You will **not** be charged today. If you cancel less than **24 hours** before your reservation, or don't arrive, we will charge **$25 per guest**."*
> ☐ *I agree to the cancellation and no-show policy.* (unchecked by default; the exact wording version, time and IP are saved with the booking)
>
> **Deposit example:** *"A deposit of **$20 per guest** is charged today and **applied to your bill**. Cancel at least **48 hours** ahead for a full refund; later cancellations and no-shows forfeit the deposit."*

**B. Host dashboard** (tablet-first, also great on a laptop)
- **Location switcher** at the top
- **Live floor view**: tables colored by status (open · reserved soon · seated · over time), with a turn-time countdown on each seated table
- **Today list / timeline** of reservations with one-tap **arrive · seat · no-show · cancel**
- **Walk-in seating**: enter party size, and the system suggests the best table that's free long enough
- **Waitlist panel**: quoted time, "text: table ready", status (waiting · notified · seated · left)
- **Guest notes & tags** (VIP, allergy, regular) visible right on the reservation

**C. Admin settings → Locations**
- Add/edit location: name, address, phone, time zone, **hours & service periods**, **table layout** (tables, seats, areas, combinations), **turn times** (by party size, 2–4 h defaults), **booking rules**, **deposit / card-hold rules**, Square location link
- Staff & roles (owner / manager / host per location)

**D. Guest profile** (simple): contact info, tags, notes, visit history across locations, no-show count

## 5. Three-phase build

### Phase 1: Clickable app with mock data
**Goal:** see and click every screen before any real data exists.
- Next.js app with all four screens above, on **mock data for 3 locations** (about 30 seats each, realistic tables and turn times)
- Guest flow end-to-end, with a **fake card step** (no money)
- Host dashboard: location switcher, floor view, timeline, walk-in seating, waitlist, guest notes
- Admin location settings: add/edit locations, tables, turn times, deposit rules
- **Availability logic written as plain, tested functions** (which times are bookable, which table fits best), so it carries straight into Phase 2
- Runs on the Debian server at a staff-only test address behind Cloudflare Access
- **Start the SMS number registration (10DLC) now**, since it takes 2–4 weeks

**Done when:** you can book, seat, waitlist and switch locations on the tablet and laptop, and you're happy with the screens.

### Phase 2: Real database & double-booking locks
**Goal:** real data, safe for many simultaneous bookings.
- Self-hosted Supabase on Debian; schema from §3 with `location_id` everywhere; staff logins; Row-Level Security per location
- **Double-booking locks in the database itself:**
  - each booked table stores its time range, and Postgres **refuses any overlap** on the same table (an exclusion constraint)
  - every booking runs in **one transaction**, so table, pacing and combination checks all pass together or not at all
  - an **idempotency key**, so a double-tapped "Book" button creates one booking
- **Live updates**: a booking from the website appears on the host tablet instantly
- Waitlist and walk-ins use the same lock, so they can never collide with a reservation
- Seed script, audit log, nightly encrypted backups, health alert, "call us" fallback page
- Public booking page goes live through Cloudflare Tunnel (no payments yet, or "pay at restaurant" policy only)

**Done when:** a test with two people grabbing the last table at the same instant always gives it to exactly one of them, and the tablet updates live.

### Phase 3: Square holds & SMS/email reminders
**Goal:** protect revenue and cut no-shows.
- **Square card hold (default):** save card on file at booking (Web Payments SDK with 3D Secure); **no-show/late-cancel fee charged only after a manager approves**
- **Square deposit** (rules per location: e.g. 6+ guests, holidays): charged at booking and **issued as a Square digital gift card**, which the server redeems on the bill like any payment; refunds per policy
- Consent capture (wording version, time, IP) and a **dispute evidence pack**
- Square webhooks via the tunnel (signature-checked), duplicate handling, nightly reconciliation
- **SMS + email** (Twilio + Postmark): confirmation, **24 h reminder with confirm/cancel link**, waitlist "table ready" texts with replies (1 = coming, 9 = leave), STOP handling, quiet hours
- Time rules: release held tables before service, late-arrival alerts, assisted no-show at the end of the grace period

**Done when:** a sandbox booking saves a card, a no-show fee goes through after manager approval, a deposit shows up on a Square bill, and reminders and waitlist texts arrive.

### After Phase 3 (from the research, in order of value)
Square spend → guest profiles · "Notify me" when a full slot opens · smart table re-shuffling · learned turn times · private post-visit feedback · two-way SMS inbox · basic reports per location.

## 6. Still to confirm (small)
1. **Deposit as gift card:** ask your accountant whether a deposit issued as a Square gift card raises any state gift-card rules. The fallback is an "Other: Reservation deposit" tender.
2. **SMS numbers:** one per location (recommended, so replies route to the right host stand) or one shared?
3. **Default policy per location:** card hold for everyone, or only for large parties and peak nights?
4. **Typical turn times** by party size at each location (we'll preload 2 h for 1–2 guests, 2.5 h for 3–4, 3 h for 5–6, 4 h for 7+).
