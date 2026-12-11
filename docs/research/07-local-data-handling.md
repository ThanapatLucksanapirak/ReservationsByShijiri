# 07 — Local Data Handling (Reservations + Waitlist)

_Research date: 2026-12-11. Status: draft for the framework decision. No code has been written._

Conventions used below:
- **(unverified)** means the claim comes from general knowledge, not from a source checked for this report.
- "Verified" items cite a URL in [Sources](#11-sources). Most checks were done with web search. Where a search result only summarised a page, that is noted.

---

## 1. Summary and recommendation

**Recommendation: one local server process owns one SQLite database file (WAL mode). Every device on the restaurant LAN (host-stand tablet, manager laptop, kitchen screen) is a thin browser client of that server. Live updates go out over Server-Sent Events (SSE) or WebSockets. Write the schema so it is Postgres-portable from day one.**

Why:

1. **One writer, one truth.** A single restaurant has very low write volume, maybe a few hundred writes per service. SQLite in WAL mode handles that easily. Because SQLite serialises writes, preventing double-booking is a simple "check and insert inside one `BEGIN IMMEDIATE` transaction".
2. **Operationally trivial.** No database daemon and no Docker. A backup is one file (plus WAL), and Litestream or a scheduled `VACUUM INTO` can copy it off the machine.
3. **Clean path to the cloud.** If you use an ORM or query builder with Postgres support, text UUIDv7 IDs, integer cents, UTC timestamps and no SQLite-only tricks, moving to hosted Postgres is a data copy plus a driver swap, not a rewrite.
4. **Fits either stack.** Node/TS: Drizzle, Prisma 7 (better-sqlite3 adapter), Kysely, or the built-in `node:sqlite`. Python: SQLAlchemy 2 + Alembic, or the Django ORM.
5. **Hold off on local-first sync engines for v1.** Zero, PowerSync, Electric, Turso Sync, RxDB and Replicache all solve a harder problem than you have: many devices writing while disconnected from each other. On one LAN with one server, devices are almost never disconnected from each other, only from the internet. The sync engines also add a Postgres + sync-server dependency (Zero, PowerSync, Electric) or a commercial licence (RxDB SQLite storage). The vendor landscape is also moving fast: Electric Cloud is shutting down after Electric joined Databricks/Neon (Aug 2026), Supabase is acquiring Turso (Oct 2026), and Replicache is in maintenance mode. Revisit sync engines only if you need tablets to keep working when the server box itself is down.

**Strong alternative:** run Postgres locally in Docker from day one. Pick this if the chosen framework is Postgres-first (for example Rails or Django with Postgres features, Supabase-style tooling, or exclusion constraints). It removes the later SQLite → Postgres migration, at the cost of running Docker on the restaurant machine and doing `pg_dump`-style backups. **PGlite** (Postgres compiled to WASM, v0.4 in March 2026) is a viable middle ground for Node only: Postgres SQL dialect with no daemon. It is still effectively single-connection, which is fine behind one server process.

**Hard constraint the owner should know now:** anything that must be reachable *from the internet*, such as guests booking online, Stripe webhooks, and inbound SMS replies, cannot be served purely from a machine in the restaurant unless you expose it through a tunnel (for example Cloudflare Tunnel or Tailscale Funnel, both (unverified) for current terms). "Local now" therefore realistically means **staff-facing app local, with guest-facing online booking deferred or tunnelled**. See section 3.4.

---

## 2. Options comparison

| Option | What it is | Pros for this use case | Cons for this use case | Stack fit | Verdict |
|---|---|---|---|---|---|
| **SQLite file DB** (better-sqlite3, `node:sqlite`, Drizzle, Prisma 7, Kysely; Python `sqlite3`, SQLAlchemy, Django) | Embedded relational DB in one file | Zero ops; ACID; fast; WAL allows concurrent readers plus one writer; serialised writes make anti-double-booking simple; trivial file backup; huge ecosystem | One machine only (no network access to the file; never put it on a network share); fewer types (no native timestamptz, enums or ranges, so the app enforces them); no exclusion constraints; built-in encryption needs SQLCipher or SQLite3MultipleCiphers | Node/TS and Python both excellent. `node:sqlite` is still "release candidate" stability in Node 28 nightly docs; better-sqlite3 is the proven choice. Prisma 7 uses `@prisma/adapter-better-sqlite3`. Drizzle 1.0 is still RC (0.45.x stable). | **Recommended** |
| **JSON files** | Hand-rolled persistence | Easiest to understand | No transactions, so concurrent writes from two devices corrupt or lose data; no constraints or queries; double-booking prevention means writing your own lock manager; painful migration | Any | **Reject** (fine only for seed fixtures) |
| **Browser IndexedDB / localStorage** | Storage inside each browser | Works offline per device | Data lives in *each* device separately, so the tablet and laptop do not share data without a sync layer; browsers can evict storage; localStorage is about 5 MB and synchronous (unverified); hard to back up; PII sits unencrypted in browser profiles | Front-end only | **Reject** as system of record. Possible later as a read cache |
| **PGlite** (embedded Postgres in WASM) | Real Postgres running in-process in Node or the browser | Postgres dialect now, so the cloud move is almost free; no daemon; v0.4 adds PostGIS and connection multiplexing; very popular (about 10M weekly downloads, June 2026) | Single-connection by design (multiplexing is new); WASM performance and maturity are below native Postgres; Node/browser only; ownership changed (Electric → Databricks/Neon, Aug 2026), though it stays open source | Node/TS only | **Viable alternative** if you are on Node and want Postgres semantics without Docker |
| **Local Postgres via Docker** | Full Postgres server on the restaurant machine | Exact parity with hosted Postgres; exclusion constraints, `timestamptz`, enums, row locking; no later migration | Docker Desktop on Windows/macOS is another thing to keep running and update; backups need `pg_dump`/WAL archiving; more for a non-technical owner to support | Node/TS and Python | **Strong alternative** if the framework is Postgres-first |
| **ElectricSQL** (Postgres → client "shapes" sync) | Read-path sync from Postgres to clients, HTTP shapes | Open source (Apache 2.0); 1.0 GA in March 2025 | Needs Postgres plus the Electric service; the current version syncs *reads*, and writes go through your API; Electric Cloud is shutting down after the Databricks deal, so you would self-host | Mostly TS clients | **Not for v1** |
| **PowerSync** | Postgres (and others) ↔ client-side SQLite, bidirectional | Mature v1; SQLite on each client; offline writes queue and upload; self-hosted Open Edition is free and source-available; client encryption docs exist | Needs a backend DB plus the PowerSync service; sync rules and conflict handling to design; heavy for one restaurant | TS/JS, Flutter, Kotlin, Swift; backend is any language | **Later option** if offline tablets become a requirement |
| **Replicache / Zero (Rocicorp)** | Client-side cache with server-authoritative mutations | Zero reached 1.0 (stable) in mid-2026 and is now at 1.12+; great real-time UX | Zero needs Postgres 15+ with logical replication plus `zero-cache`; Replicache is in maintenance mode (open sourced, free) | TS only | **Not for v1** |
| **RxDB** | NoSQL local-first DB with replication plugins | Many storage backends; reactive queries | Document model fits relational reservations poorly; production SQLite storage is a paid annual Premium plugin (the free trial is capped at 300 docs) | JS/TS | **Reject** |
| **Turso / libSQL** | SQLite fork; embedded replicas plus Turso Sync | SQLite-compatible; classic embedded replicas are production-ready; the newer `@tursodatabase/sync` gives local writes plus explicit push/pull | Classic embedded replicas send *writes to the cloud primary*, so they do not work offline; the offline-write sync product is newer; company is being acquired by Supabase (Oct 2026) | TS, Python, Go, Rust SDKs | **Watch.** Plain libSQL could stand in for SQLite now and give a "SQLite in the cloud" path instead of Postgres |

**Bottom line:** SQLite behind a single local server is the simplest correct option. Postgres (Docker or PGlite) is the choice if you want to skip the later dialect migration. Sync engines solve a problem one restaurant on a LAN mostly does not have.

---

## 3. Multi-device and offline architecture

### 3.1 Recommended topology (LAN client/server)

```
                 ┌──────────────── restaurant LAN (Wi-Fi + wired) ────────────────┐
                 │                                                                │
  Host tablet ───┤ HTTPS + SSE/WebSocket   ┌──────────────────────────────┐        │
  Manager laptop ┤ ─────────────────────▶  │  "Restaurant server"         │        │
  Kitchen/bar TV ┤                         │  (mini PC / NUC, on a UPS)   │        │
                 │                         │  • App server (API + UI)     │        │
                 │                         │  • SQLite file (WAL)         │        │
                 │                         │  • Outbox worker             │──┐     │
                 │                         │  • Backup agent (Litestream) │  │     │
                 │                         └──────────────────────────────┘  │     │
                 └───────────────────────────────────────────────────────────┼─────┘
                                                                              │ internet (when available)
                                             Stripe API · SMS/email provider · S3/B2 backups
```

- **Dedicated always-on box, not the manager's laptop.** Laptops sleep, leave the building and get updated at bad moments. A small fanless mini PC on a UPS is cheap insurance (unverified, general practice).
- **Every client is a browser.** No data lives on the tablet, so a lost tablet leaks nothing beyond a session token. Clients can be a PWA for a full-screen, kiosk-like experience.
- **Stable address.** Give the server a fixed LAN IP or mDNS name (for example `reservations.local`), and serve HTTPS with a local CA (mkcert) or Tailscale certificates so PWA and service-worker features work (unverified on specific tooling).

### 3.2 Real-time updates

- **SSE** (Server-Sent Events) is enough. Updates flow server → client, while clients send writes as normal HTTP POST/PATCH. SSE auto-reconnects, works through simple proxies and is in every framework.
- **WebSockets** are needed only for true bidirectional streams, which this app does not need. Socket.IO, Phoenix Channels, Django Channels and similar are all fine if the framework prefers them.
- **Pattern:** after each committed transaction, publish an event `{type: "reservation.updated", id, version}` on an in-process event bus, then fan it out to SSE subscribers. Clients either patch local state or refetch the affected resource. On reconnect, clients refetch "today's book" so missed events cannot leave them stale.
- Include a monotonically increasing `version` or `updated_at` on rows so clients ignore out-of-order events.

### 3.3 Offline resilience: what fails when the internet drops

| Function | Needs internet? | Behaviour when internet is down |
|---|---|---|
| View/edit reservations, waitlist, floor plan, seat tables | **No** (LAN only) | Works normally |
| Add walk-in to waitlist | No | Works. The "text me when ready" SMS is queued |
| Send SMS/email (confirmations, table ready) | Yes | Written to a **transactional outbox** table and sent with retry/backoff when the internet returns. Staff UI shows "not sent yet", and the host can call the guest instead |
| Stripe card hold / SetupIntent / capture no-show fee | Yes | Reservation is saved with `payment_status = pending_card`. Capture/cancel jobs go in the outbox. Card *entry* by a guest is impossible offline |
| Guest online booking | Yes, *and* needs inbound reachability | See 3.4 |
| Stripe webhooks / inbound SMS replies | Inbound | Missed while down. Reconcile on reconnect by polling Stripe for PaymentIntents/SetupIntents in non-final states. Stripe also retries webhook delivery for a period (unverified duration) |
| Off-site backups | Yes | Litestream/rsync resumes. Local WAL and snapshots continue |
| **LAN or power failure** | — | UPS on the server and Wi-Fi AP. Print or export the next 2–3 hours of the book every 30 min (or auto-PDF) as a paper fallback |

**Outbox pattern** (strongly recommended): any external side effect is written as a row in `outbox` *inside the same DB transaction* as the business change. A worker sends it and marks it done. You never lose a "table ready" SMS because the app crashed between commit and send, and you never send for a change that rolled back.

**Stripe holds and time:** a standard online card authorization lasts about 7 days (Visa customer-initiated 7 days, merchant-initiated 5), and Stripe tells you to read `capture_before` on the Charge rather than hard-coding windows. Extended authorizations (up to about 30 days) are limited to certain cases. For bookings more than about 5 days out, the usual pattern is a **SetupIntent** (save card) at booking, then a merchant-initiated charge for a no-show fee. Store `capture_before` on `payment_hold`. Detailed Stripe design belongs in the payments research doc.

### 3.4 The "guest books online" problem

A local-only server cannot accept public bookings without being exposed. Options to raise in the framework discussion:

1. **Phase 1: staff-only.** Phone and walk-in bookings are entered by staff. No public exposure. Simplest and most private.
2. **Tunnel.** Expose only `/book` and `/webhooks/*` through an outbound tunnel (Cloudflare Tunnel, Tailscale Funnel; unverified current terms). The local box stays the system of record. Risk: if restaurant internet or power is down, online booking is down.
3. **Hybrid (early cloud).** A small hosted booking front end and database, with the local server as the staff app. This brings in a sync problem, so it is usually better to go straight to "hosted backend + LAN clients" when online booking is needed. This is the natural trigger for the cloud migration in section 9.

### 3.5 When would local-first sync be worth it?

Only if the **server box** being down must not stop the host stand, for example because the tablet must keep seating guests during a hardware failure. Then PowerSync (client SQLite with an upload queue) or Zero is the right class of tool, and both expect a Postgres backend. That argues for Postgres as the server DB if this requirement is likely. A cheaper mitigation is a warm-standby second box restored from Litestream, plus the paper fallback.

---

## 4. Draft data model

Design rules (portable SQLite ↔ Postgres):
- **IDs:** `TEXT` UUIDv7 (time-ordered, generated in the app, safe to create offline, no autoincrement collisions on merge).
- **Money:** integer minor units (`amount_cents`) plus `currency` (ISO 4217).
- **Instants:** UTC. SQLite: ISO-8601 `TEXT` `...Z` or integer epoch ms, chosen once and used everywhere. Postgres: `timestamptz`.
- **Local dates/times** (service date, shift start "17:00"): stored as *local wall-clock* values plus the restaurant's IANA time zone. See section 5.
- **Enums:** `TEXT` with `CHECK (status IN (...))`, which works identically in both databases. Avoid Postgres-native `ENUM` types until after the migration.
- **Every mutable table:** `created_at`, `updated_at`, `version INTEGER` (optimistic locking), and `deleted_at` where soft-delete makes sense.
- **Single-tenant now, multi-location ready:** a `restaurant_id` FK on top-level tables costs little and makes a second location or SaaS hosting possible later.

### 4.1 Entities

**RestaurantSettings** (`restaurant`)
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name, phone, email, address | text | Business info, not PII |
| time_zone | text | IANA, for example `America/Chicago`. **Never an offset** |
| currency | text | `USD` |
| default_turn_minutes | int | Fallback dining duration |
| turn_rules | json | Party size → minutes, for example `{ "1-2": 75, "3-4": 90, "5+": 120 }` |
| booking_window_days | int | How far ahead guests can book |
| slot_interval_minutes | int | 15 |
| no_show_fee_cents, deposit_policy | int / json | Payment policy |
| data_retention_days | int | Inactive-guest purge threshold |
| sms_enabled, email_enabled | bool | |

**ServicePeriod / Shift** (`service_period`): recurring definition
| Field | Type | Notes |
|---|---|---|
| id, restaurant_id | uuid | |
| name | text | "Dinner", "Brunch" |
| days_of_week | text/int bitmask | Mon–Sun |
| start_local, end_local | text `HH:MM` | Local wall clock. `end_local` < `start_local` means it crosses midnight |
| last_seating_local | text `HH:MM` | |
| floor_plan_id | uuid FK | Which layout applies |
| max_covers_per_slot | int | Pacing |
| max_parties_per_slot | int | Pacing |
| effective_from, effective_to | date | Seasonal changes |

**ServicePeriodException** (`shift_override`): holidays, closures, private events
| Field | Type | Notes |
|---|---|---|
| id, service_period_id (nullable) | uuid | |
| service_date | date | Local date |
| kind | text | `closed`, `modified_hours`, `private_event`, `blocked_tables` |
| start_local, end_local, pacing overrides | | |

**FloorPlan** (`floor_plan`): id, restaurant_id, name ("Summer patio"), is_active, canvas width/height.

**Section** (`section`): id, floor_plan_id, name ("Bar", "Patio", "Server A"), color, sort_order.

**Table** (`dining_table`; avoid the reserved word `table`)
| Field | Type | Notes |
|---|---|---|
| id, floor_plan_id, section_id | uuid | |
| label | text | "12", "B3" — unique per floor plan |
| min_covers, max_covers | int | |
| shape | text | `round`, `square`, `rect`, `booth`, `bar_seat` |
| x, y, w, h, rotation | real | Floor-plan coordinates |
| is_reservable_online | bool | |
| is_active | bool | |
| attributes | json/tags | window, high-top, accessible |

**TableCombination** (`table_combination` plus `table_combination_member`)
| Field | Type | Notes |
|---|---|---|
| id, floor_plan_id, name | | "12+13" |
| min_covers, max_covers | int | |
| member: combination_id, table_id | composite PK | |

**StaffUser** (`staff_user`): id, restaurant_id, name, email (nullable), pin_hash (tablet quick login), password_hash, role_id, is_active, last_login_at.

**Role** (`role`): id, name (`owner`, `manager`, `host`, `server`, `readonly`), permissions (json list such as `reservation.write`, `guest.export`, `guest.delete`, `payment.capture`, `settings.write`).

**Guest** (`guest`) — **contains PII**
| Field | Type | Notes |
|---|---|---|
| id, restaurant_id | uuid | |
| first_name, last_name | text | |
| phone_e164 | text | Normalised. Unique per restaurant where present |
| email | text | Lower-cased. Unique per restaurant where present |
| sms_opt_in, email_opt_in, marketing_opt_in | bool + `*_at` timestamps | Consent records |
| birthday_month_day | text `MM-DD` | Optional; avoid full date of birth |
| allergies / dietary | text | Sensitive. Keep minimal and staff-visible only |
| visit_count, no_show_count, cancel_count, last_visit_at | int / ts | Denormalised stats |
| stripe_customer_id | text | `cus_...` only |
| is_vip, is_blocked | bool | |
| anonymized_at | ts | Set when a deletion request is processed |

**Tag** (`tag`, `guest_tag`, `reservation_tag`): id, restaurant_id, name ("VIP", "Anniversary", "Allergy: nuts"), category (`guest` | `visit`), color. Many-to-many via join tables.

**Note** (`note`): id, guest_id (nullable), reservation_id (nullable), author_staff_id, body, visibility (`all_staff` | `managers`), created_at. Polymorphic by nullable FKs plus a CHECK that exactly one is set.

**Reservation** (`reservation`)
| Field | Type | Notes |
|---|---|---|
| id, restaurant_id, guest_id | uuid | |
| service_date | date | Local business date (a 00:30 seating belongs to the previous day's dinner) |
| service_period_id | uuid FK | |
| starts_at | timestamptz (UTC) | Instant |
| ends_at | timestamptz (UTC) | `starts_at + turn duration`; stored for overlap queries |
| party_size | int | |
| status | text enum | See 4.3 |
| source | text | `phone`, `walk_in_converted`, `online`, `staff`, `third_party` |
| channel_ref | text | External reference if any |
| special_request | text | Guest-entered |
| confirmation_code | text | Short, unique, non-guessable |
| payment_status | text | `none`, `pending_card`, `card_on_file`, `authorized`, `captured`, `released`, `failed` (derived from PaymentHold, but cached here) |
| created_by_staff_id | uuid nullable | |
| idempotency_key | text unique nullable | Prevents duplicate online submissions |
| cancelled_at, cancel_reason, no_show_at | | |
| version | int | Optimistic lock |

**ReservationTable** (`reservation_table`): links a reservation to one or more tables (or a combination).
| Field | Type | Notes |
|---|---|---|
| reservation_id, table_id | composite PK | |
| starts_at, ends_at | ts | **Denormalised copy** of the reservation window so overlap checks and Postgres exclusion constraints work per table |
| is_active | bool | false when the reservation is cancelled or no-show, so the slot is freed |

**WaitlistEntry** (`waitlist_entry`)
| Field | Type | Notes |
|---|---|---|
| id, restaurant_id, guest_id (nullable for "name only") | uuid | |
| guest_name_snapshot, phone_e164_snapshot | text | Walk-ins may not become guests |
| party_size | int | |
| service_date | date | |
| added_at | ts | Queue order |
| quoted_wait_minutes | int | |
| quoted_ready_at | ts | |
| status | text enum | See 4.3 |
| notified_at, responded_at, seated_at, removed_at | ts | |
| seating_preference | text | `any`, `bar`, `patio`, `inside` |
| priority | int | Manual bump |
| version | int | |

**Visit / Seating** (`visit`): the actual occupancy of tables, for both reservations and walk-ins.
| Field | Type | Notes |
|---|---|---|
| id, restaurant_id | uuid | |
| reservation_id | uuid nullable | One of reservation or waitlist (or neither for an instant walk-in) |
| waitlist_entry_id | uuid nullable | |
| guest_id | uuid nullable | |
| party_size | int | Actual covers |
| seated_at, expected_end_at, cleared_at | ts | |
| status | text enum | `seated`, `ordered`, `mains`, `dessert`, `check_dropped`, `paid`, `cleared` (configurable "table status") |
| server_staff_id | uuid nullable | |
| spend_cents | int nullable | Optional, manual or from POS later |
| **VisitTable** (`visit_table`) | visit_id, table_id, seated_at, cleared_at | Tables occupied, allowing moves mid-meal |

**PaymentHold** (`payment_hold`) — **Stripe IDs only**
| Field | Type | Notes |
|---|---|---|
| id, reservation_id | uuid | |
| kind | text | `card_on_file` (SetupIntent), `authorization` (PaymentIntent, manual capture), `deposit` (captured), `no_show_charge` |
| stripe_customer_id | text | `cus_…` |
| stripe_setup_intent_id | text | `seti_…` |
| stripe_payment_method_id | text | `pm_…` |
| stripe_payment_intent_id | text | `pi_…` |
| card_brand, card_last4, card_exp_month/year | text/int | Display-only fields Stripe returns. Acceptable but optional |
| amount_cents, currency | | |
| status | text enum | See 4.3 |
| capture_before | ts | From Stripe Charge `capture_before` |
| last_stripe_event_id | text | Idempotent webhook processing |
| failure_code, failure_message | text | |

**Notification / MessageLog** (`message_log`)
| Field | Type | Notes |
|---|---|---|
| id, restaurant_id | uuid | |
| direction | text | `outbound`, `inbound` |
| channel | text | `sms`, `email` |
| guest_id, reservation_id, waitlist_entry_id | uuid nullable | |
| template_key | text | `reservation_confirmation`, `table_ready`, `reminder_24h` |
| to_address | text | PII. Redact on anonymisation |
| body | text | PII. Consider storing a template key plus params instead, and purging bodies after N days |
| provider, provider_message_id | text | For example Twilio SID |
| status | text enum | `queued`, `sending`, `sent`, `delivered`, `failed`, `undeliverable`, `received` |
| error_code | text | |
| queued_at, sent_at, delivered_at | ts | |

**Outbox** (`outbox`): id, kind (`send_sms`, `send_email`, `stripe_capture`, `stripe_cancel`, ...), payload json, status (`pending`, `in_flight`, `done`, `dead`), attempts, next_attempt_at, last_error, created_at. This is internal plumbing; `message_log` is the user-visible history.

**AuditLog** (`audit_log`): append-only.
| Field | Type | Notes |
|---|---|---|
| id | uuid | |
| at | ts | |
| actor_staff_id | uuid nullable | null = system/guest |
| actor_kind | text | `staff`, `guest_online`, `system`, `stripe_webhook` |
| action | text | `reservation.create`, `reservation.status_change`, `guest.export`, `guest.anonymize`, `payment.capture` |
| entity_type, entity_id | text | |
| changes | json | Field-level diff. **Exclude or hash PII fields** so the audit log does not keep deleted data |
| ip / device_id | text | |

### 4.2 ER diagram

```mermaid
erDiagram
    RESTAURANT ||--o{ SERVICE_PERIOD : defines
    RESTAURANT ||--o{ SHIFT_OVERRIDE : has
    RESTAURANT ||--o{ FLOOR_PLAN : has
    RESTAURANT ||--o{ STAFF_USER : employs
    RESTAURANT ||--o{ GUEST : knows
    RESTAURANT ||--o{ TAG : defines
    ROLE ||--o{ STAFF_USER : grants
    SERVICE_PERIOD }o--|| FLOOR_PLAN : uses
    SERVICE_PERIOD ||--o{ SHIFT_OVERRIDE : "overridden by"
    FLOOR_PLAN ||--o{ SECTION : contains
    FLOOR_PLAN ||--o{ DINING_TABLE : contains
    SECTION ||--o{ DINING_TABLE : groups
    FLOOR_PLAN ||--o{ TABLE_COMBINATION : offers
    TABLE_COMBINATION ||--|{ TABLE_COMBINATION_MEMBER : has
    DINING_TABLE ||--o{ TABLE_COMBINATION_MEMBER : "part of"
    GUEST ||--o{ RESERVATION : books
    SERVICE_PERIOD ||--o{ RESERVATION : "falls in"
    RESERVATION ||--o{ RESERVATION_TABLE : "assigned"
    DINING_TABLE ||--o{ RESERVATION_TABLE : "held by"
    GUEST |o--o{ WAITLIST_ENTRY : joins
    RESERVATION |o--o| VISIT : "becomes"
    WAITLIST_ENTRY |o--o| VISIT : "becomes"
    GUEST |o--o{ VISIT : makes
    VISIT ||--|{ VISIT_TABLE : occupies
    DINING_TABLE ||--o{ VISIT_TABLE : "occupied by"
    STAFF_USER |o--o{ VISIT : serves
    RESERVATION ||--o{ PAYMENT_HOLD : secures
    GUEST ||--o{ NOTE : about
    RESERVATION ||--o{ NOTE : about
    STAFF_USER ||--o{ NOTE : writes
    GUEST ||--o{ GUEST_TAG : tagged
    TAG ||--o{ GUEST_TAG : applies
    RESERVATION ||--o{ RESERVATION_TAG : tagged
    TAG ||--o{ RESERVATION_TAG : applies
    GUEST |o--o{ MESSAGE_LOG : receives
    RESERVATION |o--o{ MESSAGE_LOG : about
    WAITLIST_ENTRY |o--o{ MESSAGE_LOG : about
    STAFF_USER |o--o{ AUDIT_LOG : performs

    RESTAURANT {
        uuid id PK
        text name
        text time_zone "IANA"
        int slot_interval_minutes
        json turn_rules
        int data_retention_days
    }
    SERVICE_PERIOD {
        uuid id PK
        uuid restaurant_id FK
        text name
        int days_of_week
        text start_local "HH:MM"
        text end_local "HH:MM"
        int max_covers_per_slot
    }
    DINING_TABLE {
        uuid id PK
        uuid floor_plan_id FK
        uuid section_id FK
        text label
        int min_covers
        int max_covers
    }
    GUEST {
        uuid id PK
        text first_name
        text last_name
        text phone_e164
        text email
        text stripe_customer_id
        ts anonymized_at
    }
    RESERVATION {
        uuid id PK
        uuid guest_id FK
        date service_date
        ts starts_at "UTC"
        ts ends_at "UTC"
        int party_size
        text status
        text confirmation_code
        int version
    }
    RESERVATION_TABLE {
        uuid reservation_id PK
        uuid table_id PK
        ts starts_at
        ts ends_at
        bool is_active
    }
    WAITLIST_ENTRY {
        uuid id PK
        uuid guest_id FK
        int party_size
        ts added_at
        int quoted_wait_minutes
        text status
    }
    VISIT {
        uuid id PK
        uuid reservation_id FK
        uuid waitlist_entry_id FK
        ts seated_at
        ts cleared_at
        text status
    }
    PAYMENT_HOLD {
        uuid id PK
        uuid reservation_id FK
        text stripe_payment_intent_id
        text stripe_setup_intent_id
        text stripe_payment_method_id
        int amount_cents
        text status
        ts capture_before
    }
    MESSAGE_LOG {
        uuid id PK
        text direction
        text channel
        text template_key
        text status
        text provider_message_id
    }
    AUDIT_LOG {
        uuid id PK
        ts at
        uuid actor_staff_id FK
        text action
        text entity_type
        text entity_id
        json changes
    }
```

### 4.3 Status enums

**Reservation.status**
| Value | Meaning | Allowed next |
|---|---|---|
| `pending` | Created but awaiting a required step (card hold, or staff approval for large parties) | `booked`, `cancelled` |
| `booked` | Holds capacity | `confirmed`, `arrived`, `seated`, `cancelled`, `no_show` |
| `confirmed` | Guest reconfirmed (SMS reply or call) | `arrived`, `seated`, `cancelled`, `no_show` |
| `arrived` | Checked in, waiting at bar or lobby (partial or full party) | `seated`, `cancelled` |
| `seated` | A Visit exists | `completed` |
| `completed` | Visit cleared | (terminal) |
| `cancelled` | By guest or restaurant (`cancel_reason` / `cancelled_by`) | (terminal; staff may reinstate to `booked` with an audit entry) |
| `no_show` | Not arrived by grace period; may trigger a fee | (terminal; reversible by a manager) |

"Late" is *derived* (`now > starts_at + grace` while `booked`/`confirmed`). It is not stored, which avoids a background job flipping statuses.

**WaitlistEntry.status**
| Value | Meaning |
|---|---|
| `waiting` | In queue |
| `notified` | "Table ready" sent (`notified_at`) |
| `confirmed` | Guest replied they are coming (optional) |
| `seated` | Visit created (terminal) |
| `left` | Guest left or no response (terminal) |
| `removed` | Staff removed or cancelled (terminal) |

**PaymentHold.status**: `setup_pending` → `card_saved` (SetupIntent succeeded) / `authorization_pending` → `authorized` (PaymentIntent `requires_capture`) → `captured` | `released` (cancelled) | `expired` (passed `capture_before`) | `failed` | `refunded`.

**Visit.status** (configurable "table status"): `seated` → `ordered` → `mains` → `dessert` → `check_dropped` → `paid` → `cleared`.

**MessageLog.status**: `queued`, `sending`, `sent`, `delivered`, `failed`, `undeliverable`, `received`.

---

## 5. Time zones and DST

**Rules**
1. **Instants in UTC** (`starts_at`, `ends_at`, `created_at`, `seated_at`). SQLite: one canonical format (ISO-8601 with `Z`, or epoch ms). Postgres: `timestamptz`.
2. **The restaurant has an IANA zone** (`America/New_York`), stored once in `restaurant.time_zone`. Never store an offset like `-05:00` as "the restaurant's zone", because offsets change with DST.
3. **Recurring rules in local wall time.** Shift "Dinner 17:00–22:00 Tue–Sun" is stored as `17:00` local plus the zone, *not* `22:00Z`. Converting a recurring rule to UTC once makes it shift by an hour twice a year.
4. **Generate slots in local time, then convert.** For a requested `service_date`, build local datetimes (`2026-03-08 17:00`, `17:15`, …) in the restaurant zone and convert each to UTC for storage and overlap math.
5. **Store `service_date` (local business date) on reservations and waitlist entries.** A 00:30 seating in a dinner shift that crosses midnight belongs to the *previous* business date. Reports, "today's book" and pacing should use `service_date`, not `date(starts_at)`.
6. **Durations are elapsed time.** A 90-minute turn is 90 real minutes (`ends_at = starts_at + 90 min` in UTC), even across a DST change.

**DST pitfalls** (US: second Sunday of March and first Sunday of November at 02:00 local; other regions differ (unverified per region))
- **Spring-forward gap:** local 02:00–02:59 does not exist. A late-night shift (bars) with slots at 02:15 must skip them. Libraries either throw or shift forward, so pick the behaviour explicitly and test it.
- **Fall-back overlap:** local 01:00–01:59 happens twice. A slot "01:30" is ambiguous. Choose a policy (for example earliest instance) and keep UTC as the truth, so two reservations at "01:30" are distinguishable.
- **Shift length changes:** a 21:00–03:00 shift is 5 or 7 real hours on DST nights. Pacing per slot is unaffected if slots are generated locally.
- **Clients in other zones:** a guest booking from another time zone must see *restaurant-local* time. Always format with the restaurant zone, never the browser's default.
- **Server clock:** the server box should run NTP and may use any OS zone. Code must never rely on the server's local zone. Use UTC internally and the restaurant zone explicitly.
- **tzdata updates:** governments change DST rules. Keep the OS/runtime tz database updated (Node bundles ICU; Python `zoneinfo` uses the system database or the `tzdata` package) (unverified detail).

**Libraries** (unverified current status; check during framework selection): JS uses the `Temporal` API where available, otherwise Luxon, date-fns-tz or Day.js with tz. Python uses `zoneinfo` (stdlib) with `datetime`, using `fold` for ambiguous times.

**Test cases to keep:** slot generation on the spring-forward and fall-back Sundays; shift crossing midnight; reservation at 23:45 with a 120-minute turn (`ends_at` on the next calendar day, same `service_date`).

---

## 6. Concurrency: preventing double-booking

There are two different "double-booking" problems:
1. **Table overlap:** two active reservations or visits on the same table at overlapping times.
2. **Capacity/pacing overbooking:** too many covers in a slot when reservations are not yet assigned to tables (common: OpenTable-style systems often assign tables later).

### 6.1 SQLite (recommended v1)

- **WAL mode plus a busy timeout:** `PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;` (foreign keys are **off by default** in SQLite, so turn them on per connection).
- **One server process owns the DB.** All writes go through the API, so SQLite's single-writer lock is the global mutex.
- **Check and insert in one write transaction:** use `BEGIN IMMEDIATE` (take the write lock up front, so two "check then insert" sequences cannot interleave).
  ```sql
  BEGIN IMMEDIATE;
  -- overlap check for each candidate table
  SELECT 1 FROM reservation_table
   WHERE table_id = :t AND is_active = 1
     AND starts_at < :new_end AND ends_at > :new_start   -- half-open interval overlap
   LIMIT 1;
  -- also check visit_table for currently-seated walk-ins on that table
  -- if none: INSERT reservation, reservation_table rows, audit_log, outbox
  COMMIT;
  ```
- **Capacity/pacing:** in the same transaction, `SELECT SUM(party_size) FROM reservation WHERE service_period_id = ? AND starts_at = ? AND status IN ('pending','booked','confirmed','arrived')` and compare with `max_covers_per_slot`.
- **Uniqueness:** `UNIQUE(confirmation_code)`, `UNIQUE(idempotency_key)`, partial unique indexes such as `CREATE UNIQUE INDEX ... ON guest(restaurant_id, phone_e164) WHERE phone_e164 IS NOT NULL AND anonymized_at IS NULL` (both SQLite and Postgres support partial indexes).
- **Optimistic locking** for edits from two devices (host moves a reservation while the manager edits it): `UPDATE reservation SET ..., version = version + 1 WHERE id = :id AND version = :expected`. Zero rows affected means return HTTP 409, and the client refetches and shows "this reservation was changed by someone else".
- **Do not** keep long-running transactions open while calling Stripe or SMS. Commit the reservation (plus outbox row) first, then do external I/O.

### 6.2 Postgres (after migration, or if chosen now)

- **Exclusion constraint** gives database-enforced overlap protection:
  ```sql
  CREATE EXTENSION IF NOT EXISTS btree_gist;
  ALTER TABLE reservation_table ADD CONSTRAINT no_table_overlap
    EXCLUDE USING gist (table_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
    WHERE (is_active);
  ```
  (Standard Postgres range/exclusion feature; syntax from memory, (unverified) for this report.)
- Capacity checks: `SELECT ... FOR UPDATE` on a per-slot or per-service-period row, or `SERIALIZABLE` isolation with retry on serialization failure.
- Keep the same app-level check as in SQLite, so behaviour is identical. The constraint is the safety net.

### 6.3 Idempotency

- Online booking and staff "Save" buttons send an `Idempotency-Key` header. The server stores it on the reservation (unique), so a retry after a timeout returns the same reservation instead of creating a second one.
- Stripe calls also use Stripe idempotency keys, and webhook handlers record processed `event.id`s.

---

## 7. Security, PII and backups

### 7.1 What not to store
- **Never** card numbers (PAN), CVC, magnetic-stripe or PIN data, not even transiently in logs. Use Stripe Elements or Checkout so card data goes browser → Stripe directly. Store only Stripe object IDs (`cus_`, `pm_`, `seti_`, `pi_`, `ch_`), plus optionally brand, last4 and expiry for display. This keeps PCI scope minimal (likely SAQ A; unverified, confirm with Stripe).
- Avoid full date of birth, government IDs and free-text health detail beyond allergies needed for service.
- Do not log request bodies containing phone or email at info level. Redact in logs.
- Do not put PII into `audit_log.changes`; store field names changed, or hashes.

### 7.2 Encryption at rest
- **Baseline (required):** full-disk encryption on the server box: BitLocker (Windows), FileVault (macOS), LUKS (Linux). This protects against the most likely threat, a stolen machine, with zero app complexity (unverified, general practice).
- **Optional DB-level encryption:** SQLite has no built-in encryption. Options: SQLCipher (AES-256), SQLite3MultipleCiphers (SQLCipher-compatible schemes; Node package `better-sqlite3-multiple-ciphers` got a v6.0.0 maintenance release in April 2026), or SQLite's commercial SEE (US$2,000 perpetual licence). Turso/libSQL also offers encryption. Weigh it against key management: the key must live somewhere on the same box (OS keychain or TPM-backed). The usual conclusion for a single box is that FDE plus OS account security plus encrypted backups is enough, and DB-level encryption adds little.
- **Backups must be encrypted** before leaving the machine. Litestream 0.5 removed its built-in Age encryption, so use bucket server-side encryption (SSE) or encrypt with restic or age before upload.

### 7.3 Access control on the LAN
- HTTPS even on the LAN; separate Wi-Fi for staff devices, not shared with guest Wi-Fi.
- Staff accounts with roles. Tablet uses a quick PIN plus a device session, with auto-lock after inactivity.
- Guest export, bulk delete and settings are owner/manager only, and every such action writes to `audit_log`.

### 7.4 Backups (automated, off-machine)
- **Continuous:** Litestream streams SQLite WAL changes to S3-compatible storage (AWS S3, Backblaze B2, Cloudflare R2). v0.5 changed format and features; some users hit issues with custom S3 endpoints in 0.5.0, and later 0.5.x releases exist. Pin a version and test restore.
- **Nightly snapshot:** `VACUUM INTO '/backups/res-YYYYMMDD.db'` (consistent online copy) → encrypt → upload. Keep 7 daily, 4 weekly and 3 monthly copies. **Do not** copy the `.db` file with a plain `cp` while the app is writing.
- **Local second copy:** an external drive or NAS, so restores work without internet.
- **Restore drill:** script `restore.sh` and test it monthly. A backup you have never restored is not a backup.
- Postgres equivalent: `pg_dump` nightly plus WAL archiving (pgBackRest/WAL-G) (unverified tool choice).

### 7.5 Retention and privacy requests (GDPR / CCPA-style; legal review needed, unverified per jurisdiction)
- **Access/export:** a "Download guest data" action produces a JSON/CSV of the guest row, reservations, visits, notes, tags and message log.
- **Deletion:** **anonymise rather than hard-delete** the guest. Null or replace name, phone and email; delete notes and message bodies; set `anonymized_at`. Keep reservation and visit rows with `guest_id` pointing at the anonymised row, so cover counts and revenue reports stay correct. Ask Stripe to delete the Customer too, or detach payment methods.
- **Automatic retention:** a nightly job anonymises guests with no visit for `data_retention_days` (for example 24–36 months; a business choice), purges `message_log.body` after about 90 days, and trims `audit_log` details after about 1–2 years.
- **Backups:** deleted data persists in backups until they expire. Document the backup retention window (for example 90 days) as part of the privacy policy, and if a restore happens, re-apply pending deletions from a `deletion_request` table.
- **Consent:** store SMS/email opt-in with timestamp and source. SMS needs explicit consent and STOP handling (US TCPA / 10DLC registration; unverified detail, to be covered in the messaging research).

---

## 8. Dev data and migrations

### 8.1 Seed and fake data
- Write a **deterministic seed script** (fixed random seed) producing one restaurant with timezone and shifts, 2 floor plans (inside and patio), about 25 tables plus 3 combinations, 4 sections, 5 staff across roles, about 500 guests, and about 2,000 reservations across past and future 60 days with realistic status mix (about 5% no-show, about 10% cancelled), walk-in waitlist entries for "today", and a few payment holds in each status.
- Generators: `@faker-js/faker` (TS) or `Faker`/`factory_boy` (Python) (unverified current versions).
- **Use reserved test data:** phone numbers from fictional ranges (US 555-01xx) and `@example.com` emails, so a dev environment can never SMS or email a real person. Stripe test mode keys only (`pk_test`/`sk_test`), with test cards.
- Include **edge-case fixtures**: DST Sundays, shift crossing midnight, party of 1 and party of 20, combined tables, a reservation moved twice (version conflicts), an anonymised guest.
- Never copy a production DB to a dev laptop. If needed, run an anonymising export first.

### 8.2 Migrations
- **Schema-as-code with versioned SQL migrations committed to git:** Drizzle Kit (`generate` then `migrate`; avoid `push` in production), Prisma Migrate, Alembic (SQLAlchemy) or Django migrations.
- Run migrations **automatically on server start**, after taking a backup snapshot (`VACUUM INTO`) first. Then a failed migration means a restore, not panic.
- SQLite `ALTER TABLE` is limited (no drop/alter column in older versions; tools rebuild the table). Prefer **additive migrations** (add column, backfill, switch reads, drop later), which also keeps the Postgres move easy.
- Keep migrations in a portable subset: avoid SQLite-only functions in defaults and triggers, avoid raw `AUTOINCREMENT`, and keep JSON use light (SQLite JSON1 vs Postgres `jsonb` differ in operators).

---

## 9. Path to cloud (local → hosted)

**Trigger points:** online guest booking, more than one location, the owner wanting remote access from home, or wanting someone else to run backups and uptime.

**Steps (SQLite → hosted Postgres)**
1. **During v1, keep it portable:** ORM/query builder with a Postgres dialect; UUIDv7 text IDs; integer cents; UTC timestamps in one format; CHECK-based enums; no SQLite-specific SQL in app code; CI runs the test suite against **both** SQLite and Postgres (Docker or PGlite) from early on. This is the single most valuable habit.
2. **Generate the Postgres schema** from the same ORM models (Drizzle/Prisma/SQLAlchemy all emit Postgres DDL). Add Postgres-only safety nets: `timestamptz`, exclusion constraint (6.2), `citext` or lower-index for email.
3. **Copy data:** freeze writes (after close), export with the ORM or a script table by table in FK order, converting types (text timestamps → `timestamptz`, 0/1 → boolean). `pgloader` can migrate SQLite to Postgres directly (unverified current support details). Verify row counts and checksums.
4. **Cut over:** point the app at the hosted DB, run the smoke test, keep the SQLite file read-only as a fallback for a few weeks.
5. **Topology after cut-over:** the hosted app plus DB becomes the system of record. Restaurant devices are browser clients over the internet. **Offline resilience now matters more**, because an internet outage stops the host stand. Mitigations, in order of complexity: (a) dual-WAN / 5G backup router, (b) a printed or auto-cached read-only book (PWA service-worker cache of today's book), (c) a local-first sync engine (PowerSync or Zero against the hosted Postgres) for true offline writes. This is where the sync-engine research becomes relevant.

**Hosted Postgres options** (not evaluated here; unverified for pricing): Neon, Supabase, AWS RDS, Fly/Render/Railway-managed Postgres. Alternative path: **libSQL/Turso** ("stay SQLite, go cloud"), now part of Supabase, which avoids the dialect change but ties you to that ecosystem.

---

## 10. Open questions for the framework discussion

1. **Stack language:** Node/TS (Drizzle or Prisma 7 with better-sqlite3; PGlite option) or Python (Django or FastAPI + SQLAlchemy/Alembic)? Both support the recommendation equally.
2. **SQLite now and Postgres later, or Postgres (Docker or PGlite) from day one?** Choose Postgres now if online booking or cloud hosting is expected within about 6 months.
3. **Is online guest booking in v1?** If yes, local-only hosting needs a tunnel. Consider going hosted from the start.
4. **What hardware is the server?** A dedicated mini PC with UPS is recommended over the manager's laptop. Which OS (affects FDE, Docker and service management)?
5. **Must the host stand keep working if the server box itself dies?** If yes, plan for a sync engine or a warm standby.
6. **Table assignment model:** assign tables at booking time (strict table inventory) or pacing-only with assignment at arrival? This changes the double-booking logic (section 6).
7. **Card policy:** card-on-file plus no-show fee (SetupIntent) or authorization holds (7-day window) or deposits? This decides the `payment_hold` usage.
8. **SMS/email provider and two-way SMS for the waitlist?** Inbound replies need a public webhook (same exposure question as #3).
9. **Retention policy and jurisdiction** (GDPR, CCPA/CPRA, other state laws) for guest data, so retention numbers and consent text can be set.
10. **POS integration later?** If yes, reserve a `visit.external_check_id` and spend fields.
11. **Multi-location ever?** Keep `restaurant_id` everywhere either way. It is cheap now.
12. **Real-time transport:** SSE (simplest) or the framework's native WebSocket layer?

---

## 11. Sources

Verified via web search (December 2026) unless marked otherwise. Direct page fetches were not performed; facts come from search-result summaries of these pages.

**SQLite / Node / ORMs**
- Node.js `node:sqlite` docs (v28 nightly: "Stability 1.2 – Release candidate"; `DatabaseSync` → `Database`): https://nodejs.org/download/nightly/v28.0.0-nightly20261111e8c1160d20/docs/api/sqlite.html ; v26.13 docs: https://nodejs.org/download/release/latest-lithium/docs/api/sqlite.html
- Prisma 7 SQLite with `@prisma/adapter-better-sqlite3`: https://www.prisma.io/docs/orm/core-concepts/supported-databases/sqlite ; changelog: https://www.prisma.io/changelog/2025-11-19 ; upgrade guide: https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7
- Drizzle ORM 1.0 release candidates (0.45.x stable as of Oct 2026, per secondary sources): https://orm.drizzle.team/docs/latest-releases ; https://releasebot.io/updates/drizzle ; https://www.issoh.co.jp/md/tech/7939
- SQLite WAL and foreign keys behaviour: https://sqlite.org/wal.html , https://sqlite.org/foreignkeys.html (standard docs, from memory, not re-fetched)

**PGlite / Electric**
- PGlite v0.4 announcement (March 2026): https://electric-sql.com/blog/2026/03/25/announcing-pglite-v04
- PGlite 10M weekly downloads (June 2026): https://electric.ax/blog/2026/06/25/pglite-reaches-10-million-weekly-downloads
- PGlite repo: https://github.com/electric-sql/pglite
- Electric joining Neon at Databricks; Electric Cloud winding down (Aug 2026): https://electric.ax/blog/2026/08/11/electric-joining-databricks ; https://databricks.com/blog/electric-joins-databricks-bring-wasm-postgres-ai-agent-sandboxes ; https://neon.com/blog/electric-joins-neon
- ElectricSQL 1.0: https://electric-sql.com/blog/2025/03/17/electricsql-1.0-released

**Other sync engines**
- PowerSync (v1, self-hosted Open Edition, Electric comparison): https://powersync.com/blog/introducing-powersync-v1-0-postgres-sqlite-sync-layer ; https://powersync.com/blog/electricsql-vs-powersync ; https://docs.powersync.com/migration-guides/electric.md ; https://powersync.com/blog/powersync-changelog-february-2026 ; encryption: https://docs.powersync.com/client-sdks/advanced/data-encryption
- Zero 1.0 (stable) and later releases: https://zero.rocicorp.dev/docs/release-notes/1.0 ; https://zero.rocicorp.dev/docs/release-notes ; https://infoq.com/news/2026/06/zero-version-1
- Replicache maintenance mode: https://replicache.dev/
- RxDB Premium / SQLite storage licensing: https://rxdb.info/premium/ ; https://rxdb.info/rx-storage-sqlite.html
- Turso embedded replicas and Turso Sync: https://docs.turso.tech/features/embedded-replicas ; https://docs.turso.tech/sdk/ts/reference ; https://turso.tech/blog/turso-offline-sync-public-beta
- Supabase acquiring Turso (Oct 2, 2026): https://supabase.com/blog/supabase-is-acquiring-turso ; https://siliconangle.com/2026/10/02/database-startup-supabase-raises-150m-acquires-turso/

**Encryption / backups**
- SQLite encryption landscape: https://turso.tech/blog/sqlite-encryption-what-developers-actually-use ; SQLite3MultipleCiphers: https://utelle.github.io/SQLite3MultipleCiphers ; SQLCipher: https://github.com/sqlcipher/sqlcipher ; Electron/Node encrypted SQLite comparison: https://codenote.net/en/posts/electron-encrypted-sqlite-libraries-comparison/
- Litestream 0.5: https://fly.io/blog/litestream-v050-is-here/ ; migration guide (Age encryption removed): https://litestream.io/docs/migration/ ; caution note: https://mtlynch.io/notes/hold-off-on-litestream-0.5.0/

**Stripe holds**
- Place a hold on a payment method: https://docs.stripe.com/payments/place-a-hold-on-a-payment-method
- Extended authorization: https://docs.stripe.com/payments/extended-authorization
- Stripe support, holds longer than 7 days: https://support.stripe.com/questions/does-stripe-support-holding-an-authorization-for-more-than-7-days-before-capture

**From memory (unverified for this report):** Postgres `EXCLUDE USING gist` with `btree_gist` and `tstzrange` (https://www.postgresql.org/docs/current/rangetypes.html); Python `zoneinfo`; Temporal API availability; mkcert/Tailscale/Cloudflare Tunnel specifics; pgloader; PCI SAQ A applicability; TCPA/10DLC; GDPR/CCPA retention specifics.
