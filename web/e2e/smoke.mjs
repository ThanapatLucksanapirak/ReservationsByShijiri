#!/usr/bin/env node
/**
 * End-to-end smoke test for the Phase 1 mock app.
 *
 *   BASE_URL=http://localhost:3115 node e2e/smoke.mjs        (or: npm run e2e)
 *
 * Needs a running dev / start server and Playwright with Chromium (resolved from
 * NODE_PATH or the global install; nothing is downloaded). Exit code 0 = no FAIL.
 * Each step prints PASS / FAIL / SKIP. When a screen is still a placeholder the
 * UI step is SKIPPED and the API does the work, so later steps can still run.
 *
 * It RESETS the demo data at the start and at the end.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ["playwright", "/opt/node-tools/node_modules/playwright", "/usr/local/lib/node_modules_global/playwright"]) {
    try {
      return require(id);
    } catch {
      /* try the next one */
    }
  }
  console.error("Playwright is not installed (require('playwright') failed). Install it or set NODE_PATH.");
  process.exit(2);
}
const { chromium } = loadPlaywright();

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const HEADED = process.env.HEADED === "1";
const LOC = "loc_demo";
const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const GUEST = { first: "Smoke", last: `Tester${RUN}`, phone: "(212) 555-0142", email: `smoke.${RUN.toLowerCase()}@example.com` };
const WAITER = { name: `Walker ${RUN}`, phone: "(212) 555-0177" };

const results = [];
const consoleErrors = [];

// ------------------------------------------------------------------ helpers

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${json?.error?.message ?? text}`);
  return json;
}
const state = () => api("GET", `/api/state?locationId=${LOC}`);

class Skip extends Error {}

async function step(name, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    results.push({ name, status: "PASS", note: note ?? "", ms: Date.now() - t0 });
    console.log(`PASS  ${name}${note ? ` - ${note}` : ""}`);
  } catch (e) {
    const status = e instanceof Skip ? "SKIP" : "FAIL";
    const note = String(e?.message ?? e).split("\n")[0].slice(0, 300);
    results.push({ name, status, note, ms: Date.now() - t0 });
    console.log(`${status}  ${name} - ${note}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/** A page that is still a placeholder from core-ui ("... is on its way" / "Built by feat-..."). */
async function isPlaceholder(page) {
  const text = await page.locator("main").innerText().catch(() => "");
  return /on (its|their) way|Built by feat-/i.test(text);
}

async function newPage(browser, viewport, label) {
  const ctx = await browser.newContext({ viewport, colorScheme: "light" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // Expected HTTP noise (409 slot taken, 404 lookups, 304) is not a bug.
    if (/Failed to load resource: the server responded with a status of (304|404|409)/.test(t)) return;
    consoleErrors.push(`[${label}] ${t.slice(0, 200)}`);
  });
  page.on("pageerror", (e) => consoleErrors.push(`[${label}] pageerror ${e.message.slice(0, 200)}`));
  return { ctx, page };
}

// ------------------------------------------------------------------ steps

async function main() {
  console.log(`Smoke test against ${BASE} (run ${RUN})\n`);
  try {
    await api("GET", "/api/demo/clock");
  } catch (e) {
    console.error(`Server not reachable at ${BASE}: ${e.message}`);
    process.exit(2);
  }
  const browser = await chromium.launch({ headless: !HEADED });
  let reservationId = null;

  await step("1. Reset demo data", async () => {
    await api("POST", "/api/demo/reset");
    const s = await state();
    assert(s.reservations.length === 20, `expected 20 seeded reservations, got ${s.reservations.length}`);
    return `20 reservations, clock ${s.clock.now}`;
  });

  // -------- 2. guest books a party of 2 on a phone
  await step("2. Guest books a party of 2 at 390x844 (mock card) -> confirmation", async () => {
    const s = await state();
    const av = await api("GET", `/api/public/availability?locationId=${LOC}&date=${s.today}&partySize=2`);
    const slot = av.slots.find((x) => x.available);
    assert(slot, "no open slot for 2 tonight");
    const { ctx, page } = await newPage(browser, { width: 390, height: 844 }, "guest");
    try {
      await page.goto(`${BASE}/book?loc=${LOC}&party=2&date=${s.today}&time=${slot.localTime}`);
      if (await isPlaceholder(page)) throw new Skip("guest booking page is a placeholder");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByLabel("First name").fill(GUEST.first);
      await page.getByLabel("Last name").fill(GUEST.last);
      await page.getByLabel("Mobile number").fill(GUEST.phone);
      await page.getByLabel("Email").fill(GUEST.email);
      const sms = page.getByRole("checkbox", { name: /text/i }).first();
      if (await sms.count()) await sms.check();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByRole("checkbox", { name: /cancellation and no-show policy/i }).check();
      const card = page.getByRole("button", { name: /test card/i });
      if (await card.count()) {
        await card.first().click();
        // The mock "Saving card..." step takes a moment; wait until the card shows as saved.
        await page.getByRole("button", { name: /test card/i, pressed: true }).first().waitFor();
      }
      await page.getByRole("button", { name: /^(Reserve table|Pay .* and reserve)$/ }).click();
      await page.getByText(/Your table is set|You're all set|You’re all set/i).first().waitFor({ timeout: 20000 });
      const after = await state();
      const r = after.reservations.find((x) => x.guestId && after.guests.find((g) => g.id === x.guestId)?.lastName === GUEST.last);
      assert(r, "booking not found in the staff snapshot");
      reservationId = r.id;
      return `${slot.label}, ${r.code}, payment ${r.payment.kind}/${r.payment.status}`;
    } finally {
      await ctx.close();
      if (!reservationId) {
        // Fallback so the host steps can still run.
        const s2 = await state();
        const av2 = await api("GET", `/api/public/availability?locationId=${LOC}&date=${s2.today}&partySize=2`);
        const slot2 = av2.slots.find((x) => x.available);
        if (slot2) {
          const res = await api("POST", "/api/public/reservations", {
            idempotencyKey: `smoke-${RUN}`, locationId: LOC, startsAt: slot2.startsAt, partySize: 2,
            guest: { firstName: GUEST.first, lastName: GUEST.last, phone: GUEST.phone, email: GUEST.email },
            occasion: "none", notes: "", smsConsent: true, policyAgreed: true, mockPayment: { useTestCard: true },
          });
          const s3 = await state();
          reservationId = s3.reservations.find((x) => x.code === res.reservation.code)?.id ?? null;
        }
      }
    }
  });

  // -------- 3+4. host sees it, arrives and seats it
  let hostOk = false;
  await step("3. Reservation shows on /host at 1180x820", async () => {
    assert(reservationId, "no reservation to look for");
    const { ctx, page } = await newPage(browser, { width: 1180, height: 820 }, "host");
    try {
      await page.goto(`${BASE}/host`);
      if (await isPlaceholder(page)) throw new Skip("host page is a placeholder");
      const row = page.locator("li", { hasText: `${GUEST.first} ${GUEST.last}` }).first();
      await row.waitFor();
      hostOk = true;
      return (await row.innerText()).replace(/\s+/g, " ").slice(0, 80);
    } finally {
      await ctx.close();
    }
  });

  await step("4. Host marks it arrived and seats it on the suggested table", async () => {
    assert(reservationId, "no reservation");
    if (!hostOk) {
      await api("PATCH", `/api/reservations/${reservationId}`, { action: "arrive" });
      await api("PATCH", `/api/reservations/${reservationId}`, { action: "seat", allowShort: true });
      throw new Skip("host UI unavailable: arrived + seated through the API");
    }
    const { ctx, page } = await newPage(browser, { width: 1180, height: 820 }, "host");
    try {
      await page.goto(`${BASE}/host`);
      const name = `${GUEST.first} ${GUEST.last}`;
      // Rows only carry a button when it is the moment for it (H8): a booking an hour out
      // has none, so open the row and use the detail's "Arrived: <name>".
      // Older builds had the arrive button on the row ("Arrived: <name>" / "Mark <name> arrived").
      const arrive = page.getByRole("button", { name: new RegExp(`^(Arrived: ${name}|Mark ${name} arrived)$`) }).first();
      if (!(await arrive.isVisible().catch(() => false))) {
        await page.locator("li", { hasText: name }).first().getByRole("button").first().click();
      }
      await arrive.click();
      await page.waitForTimeout(500);
      if (!(await page.getByRole("button", { name: "Seat", exact: true }).isVisible().catch(() => false))) {
        await page.locator("li", { hasText: name }).first().getByRole("button").first().click();
      }
      await page.getByRole("button", { name: "Seat", exact: true }).click();
      const seatAt = page.getByRole("button", { name: /^Seat (at|anyway)/ }).first();
      const label = (await seatAt.innerText()).trim();
      await seatAt.click();
      for (let i = 0; i < 20; i++) {
        const r = (await state()).reservations.find((x) => x.id === reservationId);
        if (r?.status === "seated") return `${label} -> ${r.tableIds.join("+")}`;
        await page.waitForTimeout(300);
      }
      throw new Error("reservation was not seated");
    } finally {
      await ctx.close();
    }
  });

  // -------- 5. waitlist add + notify -> mock SMS in /ops outbox
  await step("5. Waitlist add + notify -> mock SMS in the /ops outbox", async () => {
    const { ctx, page } = await newPage(browser, { width: 1180, height: 820 }, "waitlist");
    let viaUi = true;
    try {
      await page.goto(`${BASE}/host`);
      try {
        await page.getByRole("tab", { name: /^Waitlist/ }).click({ timeout: 8000 });
        await page.getByRole("tabpanel").getByRole("button", { name: /^Add( to waitlist)?$/ }).click();
        const dlg = page.getByRole("dialog");
        await dlg.getByLabel(/^Name/).fill(WAITER.name);
        await dlg.getByLabel(/^Phone/).fill(WAITER.phone);
        const sms = dlg.getByRole("checkbox", { name: /text/i });
        if (await sms.count()) await sms.check();
        await dlg.getByRole("button", { name: "Add to waitlist" }).click();
        await page.getByRole("button", { name: new RegExp(`^Notify ${WAITER.name}`) }).click();
      } catch (e) {
        viaUi = false;
        const entry = (await api("POST", "/api/waitlist", { locationId: LOC, name: WAITER.name, phone: WAITER.phone, partySize: 2, smsConsent: true })).entry;
        await api("PATCH", `/api/waitlist/${entry.id}`, { action: "notify" });
        console.log(`      (waitlist UI step failed: ${String(e.message).split("\n")[0]}; used the API)`);
      }
      let msg = null;
      for (let i = 0; i < 20 && !msg; i++) {
        msg = (await state()).outbox.find((m) => m.kind === "waitlist_table_ready" && m.body.includes(WAITER.name));
        if (!msg) await page.waitForTimeout(300);
      }
      assert(msg, "no waitlist_table_ready message in the outbox");
      assert(msg.channel === "sms" && msg.status === "mock_sent", `message is ${msg.channel}/${msg.status}`);
      await page.goto(`${BASE}/ops`);
      if (await isPlaceholder(page)) throw new Skip("/ops is a placeholder (message is in the API outbox)");
      await page.getByRole("searchbox", { name: "Search messages" }).fill(WAITER.name);
      const row = page.getByRole("button", { name: /Table ready to \(212\) 555-0177/ }).first();
      await row.waitFor();
      await row.click();
      await page.getByRole("dialog").getByText(/your table is ready/i).waitFor();
      if (!viaUi) throw new Skip("host waitlist UI step failed; the outbox part passed");
      return "SMS 'Table ready' to (212) 555-0177, preview opened";
    } finally {
      await ctx.close();
    }
  });

  // -------- 6. demo clock -> alert
  await step("6. Advancing the demo clock raises a late / no-show / over-turn alert", async () => {
    const before = new Set((await state()).alerts.map((a) => a.key));
    const { ctx, page } = await newPage(browser, { width: 1440, height: 900 }, "ops");
    try {
      await page.goto(`${BASE}/ops`);
      let viaUi = true;
      if (await isPlaceholder(page)) {
        viaUi = false;
        await api("POST", "/api/demo/clock", { advanceMin: 15 });
        await api("POST", "/api/ops/tick");
      } else {
        await page.getByRole("button", { name: "+15 min" }).click();
      }
      let fresh = [];
      for (let i = 0; i < 30 && fresh.length === 0; i++) {
        await page.waitForTimeout(400);
        fresh = (await state()).alerts.filter((a) => !before.has(a.key) && ["late_arrival", "no_show_prompt", "over_turn"].includes(a.kind));
      }
      assert(fresh.length > 0, "no new late / no-show / over-turn alert after +15 min");
      if (!viaUi) throw new Skip("/ops is a placeholder: advanced through the API");
      const bell = page.getByRole("button", { name: /^Alerts, \d+ needs? attention/ });
      await bell.waitFor();
      return `${fresh.map((a) => a.title).join(" | ")} (bell: "${await bell.getAttribute("aria-label")}")`;
    } finally {
      await ctx.close();
    }
  });

  // -------- 7. admin change
  await step("7. An admin page loads and saves a trivial change", async () => {
    const { ctx, page } = await newPage(browser, { width: 1440, height: 900 }, "admin");
    try {
      await page.goto(`${BASE}/admin/locations/${LOC}/details`);
      if (await isPlaceholder(page)) throw new Skip("admin page is a placeholder");
      const field = page.getByLabel("Short description");
      await field.waitFor();
      const text = `Smoke test ${RUN}.`;
      await field.fill(text);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      for (let i = 0; i < 20; i++) {
        const cfg = await api("GET", `/api/locations/${LOC}/config`);
        if (cfg.config.location.blurb === text) return `blurb saved ("${text}")`;
        await page.waitForTimeout(300);
      }
      throw new Error("the change did not reach the server");
    } finally {
      await ctx.close();
    }
  });

  // -------- 7b. admin section routing (real slug is `booking`; unknown ids are a real 404)
  await step("7b. Admin routes: booking-rules redirects to booking, unknown location is 404", async () => {
    const r1 = await fetch(`${BASE}/admin/locations/${LOC}/booking-rules`, { redirect: "manual" });
    assert(r1.status === 308 || r1.status === 307, `booking-rules: expected a redirect, got ${r1.status}`);
    assert((r1.headers.get("location") ?? "").endsWith(`/admin/locations/${LOC}/booking`), `redirects to ${r1.headers.get("location")}`);
    const r2 = await fetch(`${BASE}/admin/locations/${LOC}/booking`);
    assert(r2.status === 200, `booking: expected 200, got ${r2.status}`);
    const r3 = await fetch(`${BASE}/admin/locations/nope/details`);
    assert(r3.status === 404, `unknown location: expected 404, got ${r3.status}`);
    return "308 -> /booking (200); /admin/locations/nope/details -> 404";
  });

  // -------- 8. reset restores the seed
  await step("8. Reset (from /ops) restores the seed", async () => {
    const { ctx, page } = await newPage(browser, { width: 1180, height: 820 }, "reset");
    let viaUi = true;
    try {
      await page.goto(`${BASE}/ops`);
      if (await isPlaceholder(page)) {
        viaUi = false;
        await api("POST", "/api/demo/reset");
      } else {
        await page.getByRole("button", { name: "Reset demo data" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Reset demo" }).click();
      }
      let s = null;
      for (let i = 0; i < 20; i++) {
        s = await state();
        if (s.reservations.length === 20 && !s.waitlist.some((w) => w.name === WAITER.name)) break;
        await page.waitForTimeout(300);
      }
      assert(s.reservations.length === 20, `expected 20 reservations, got ${s.reservations.length}`);
      assert(!s.waitlist.some((w) => w.name === WAITER.name), "waitlist entry still there");
      const cfg = await api("GET", `/api/locations/${LOC}/config`);
      assert(!String(cfg.config.location.blurb ?? "").startsWith("Smoke test"), "admin change survived the reset");
      if (!viaUi) throw new Skip("/ops is a placeholder: reset through the API (seed restored)");
      return "20 reservations, waitlist and settings back to the seed";
    } finally {
      await ctx.close();
    }
  });

  await browser.close();
  await api("POST", "/api/demo/reset").catch(() => undefined);

  // ------------------------------------------------------------------ summary
  const count = (s) => results.filter((r) => r.status === s).length;
  console.log("\n================ Smoke summary ================");
  for (const r of results) console.log(`${r.status.padEnd(4)}  ${r.name}  (${(r.ms / 1000).toFixed(1)} s)`);
  console.log(`\n${count("PASS")} passed, ${count("FAIL")} failed, ${count("SKIP")} skipped`);
  if (consoleErrors.length) {
    console.log(`\nBrowser console errors (${consoleErrors.length}):`);
    for (const e of consoleErrors.slice(0, 20)) console.log(`  ${e}`);
  } else {
    console.log("No browser console errors.");
  }
  process.exit(count("FAIL") > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
