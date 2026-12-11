# ReservationsByShijiri

A reservation + waitlist system for our restaurant: the best of OpenTable and Yelp, with data we own and no per-cover fees.

**Status:** research phase complete; no code yet.

- [Build plan](docs/PLAN.md): stack, multi-location design, 3-phase build
- [Sales feature sheet](docs/SALES_FEATURES.md)
- [Feature list](docs/FEATURES.md): everything we need, prioritized MVP / v1 / v2 / Skip
- [Thought process map](docs/THOUGHT_PROCESS_MAP.md): how research became decisions (diagrams)
- [Research reports](docs/research/): OpenTable (diner, restaurant, smart automation), Yelp, waitlists, competitors, Stripe table holding, local data, SMS & email, Square integration

**Decided:** 2–5 locations (~30 seats, 2–4 h turns) · Next.js + Supabase self-hosted on our Debian server · Cloudflare Tunnel · Square for POS, card holds & deposits · Twilio + Postmark.
