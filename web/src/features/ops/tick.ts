"use client";

import { apiSend, invalidateAll } from "@/lib/client";
import type { TickResult } from "./tickTypes";

let inflight: Promise<TickResult | null> | null = null;

/**
 * POST /api/ops/tick (single-flight per tab). After a tick that changed
 * something, every screen refreshes at once.
 * `fresh: true` waits for a running tick and then runs a new one, so the
 * result reflects a clock change that happened while the old one was running.
 */
export function runTick(opts: { fresh?: boolean } = {}): Promise<TickResult | null> {
  if (inflight) return opts.fresh ? inflight.then(() => runTick()) : inflight;
  inflight = (async () => {
    try {
      const result = await apiSend<TickResult>("POST", "/api/ops/tick", {});
      if (result.applied > 0) await invalidateAll();
      return result;
    } catch {
      return null; // offline / server restarting: the next tick tries again
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
