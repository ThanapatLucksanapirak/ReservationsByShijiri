import { dateParam, handle, intParam, ok, query, requireParam, methodNotAllowed } from "@/lib/server/http";
import { publicAvailability } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/availability?locationId&date&partySize[&token]
 * -> AvailabilityResult. `token` = manage token of a reservation being
 * changed, so its own table does not count against it.
 */
export async function GET(req: Request) {
  return handle(() => {
    const p = query(req);
    return ok(
      publicAvailability(getStore(), {
        locationId: requireParam(p, "locationId"),
        date: dateParam(p, "date"),
        partySize: intParam(p, "partySize", { min: 1, max: 99 }),
        ignoreToken: p.get("token"),
      }),
    );
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET");
export const PUT = methodNotAllowed("GET");
export const PATCH = methodNotAllowed("GET");
export const DELETE = methodNotAllowed("GET");
