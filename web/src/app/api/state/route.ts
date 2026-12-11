import { handle, notModified, ok, query, requireParam, methodNotAllowed } from "@/lib/server/http";
import { buildSnapshot } from "@/lib/server/queries";
import { findLocation, getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/state?locationId[&v=<version>] -> StaffSnapshot
 * 304 (empty body) when `v` equals the current version. Every mutation,
 * including demo-clock changes and reset, bumps the version.
 */
export async function GET(req: Request) {
  return handle(() => {
    const p = query(req);
    const locationId = requireParam(p, "locationId");
    const store = getStore();
    findLocation(store, locationId);
    const v = p.get("v");
    if (v !== null && v !== "" && Number(v) === store.version) return notModified();
    return ok(buildSnapshot(store, locationId));
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET");
export const PUT = methodNotAllowed("GET");
export const PATCH = methodNotAllowed("GET");
export const DELETE = methodNotAllowed("GET");
