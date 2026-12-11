import { isIsoDateTime } from "@/lib/domain/time";
import { invalid } from "@/lib/server/errors";
import { handle, intParam, ok, query, requireParam, methodNotAllowed } from "@/lib/server/http";
import { suggestTables } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/tables/suggest?locationId&partySize[&at][&reservationId][&allowShort=0][&areaId]
 * -> { candidates: TableCandidate[] (top 3, full turn), all: TableCandidate[], durationMin, at }
 * `at` defaults to demo-now (walk-in mode). allowShort defaults to 1: `all`
 * also lists tables free now but needed before the turn ends (fitsFullTurn false).
 */
export async function GET(req: Request) {
  return handle(() => {
    const p = query(req);
    const at = p.get("at");
    if (at !== null && at !== "" && !isIsoDateTime(at)) throw invalid("at", '"at" must be an ISO date-time.');
    return ok(
      suggestTables(getStore(), {
        locationId: requireParam(p, "locationId"),
        partySize: intParam(p, "partySize", { min: 1, max: 99 }),
        at: at ? new Date(at).toISOString() : null,
        reservationId: p.get("reservationId") || null,
        allowShort: p.get("allowShort") !== "0",
        areaId: p.get("areaId") || null,
      }),
    );
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET");
export const PUT = methodNotAllowed("GET");
export const PATCH = methodNotAllowed("GET");
export const DELETE = methodNotAllowed("GET");
