import { evaluateRules } from "@/features/ops/engine";
import { applyRuleEffects, closeOutPastDays } from "@/lib/server/commands";
import { handle, ok, methodNotAllowed } from "@/lib/server/http";
import { buildSnapshot } from "@/lib/server/queries";
import { getStore, nowIso } from "@/lib/server/store";
import type { TickResult } from "@/features/ops/tickTypes";

export const dynamic = "force-dynamic";

/**
 * POST /api/ops/tick -> close out earlier business days, then run the time-rule
 * engine for every location on the demo clock.
 * Fully synchronous inside (no await between read and write), so concurrent and
 * repeated calls are safe: a second call right after the first applies nothing.
 */
export async function POST() {
  return handle(() => {
    const store = getStore();
    const result: TickResult = { now: nowIso(store), applied: 0, skipped: 0, version: store.version, raised: [], releasedHolds: [] };
    for (const location of store.locations) {
      // Business-day rollover first, so the engine never prompts for yesterday's bookings.
      const closed = closeOutPastDays(store, location.id);
      if (closed.total > 0) {
        result.applied += closed.total;
        result.closedOut = (result.closedOut ?? 0) + closed.total;
      }
      const snap = buildSnapshot(store, location.id);
      const effects = evaluateRules({ ...snap, now: snap.clock.now });
      if (effects.length === 0) continue;
      const before = new Set(store.alerts.filter((a) => a.locationId === location.id).map((a) => a.key));
      const releasable = new Set(store.holds.filter((h) => h.locationId === location.id && !h.releasedAt).map((h) => h.id));
      const r = applyRuleEffects(store, location.id, effects);
      result.applied += r.applied;
      result.skipped += r.skipped;
      for (const a of store.alerts) {
        if (a.locationId !== location.id || before.has(a.key)) continue;
        result.raised.push({ locationId: a.locationId, id: a.id, key: a.key, kind: a.kind, severity: a.severity, title: a.title });
      }
      for (const h of store.holds) {
        if (!releasable.has(h.id) || !h.releasedAt) continue;
        const table = snap.config.tables.find((t) => t.id === h.tableId)?.name ?? "Table";
        result.releasedHolds.push({ locationId: location.id, holdId: h.id, table });
      }
    }
    result.version = store.version;
    return ok(result);
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
