import { handle, intParam, ok, query, requireParam, methodNotAllowed } from "@/lib/server/http";
import { waitQuote } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** GET /api/waitlist/quote?locationId&partySize -> WaitQuote */
export async function GET(req: Request) {
  return handle(() => {
    const p = query(req);
    return ok(
      waitQuote(getStore(), {
        locationId: requireParam(p, "locationId"),
        partySize: intParam(p, "partySize", { min: 1, max: 99 }),
      }),
    );
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET");
export const PUT = methodNotAllowed("GET");
export const PATCH = methodNotAllowed("GET");
export const DELETE = methodNotAllowed("GET");
