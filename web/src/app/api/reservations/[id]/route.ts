import { reservationAction } from "@/lib/server/commands";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { ReservationActionBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/reservations/[id]
 * { action: confirm|arrive|seat|move|finish|no_show|cancel|undo|update|charge_fee|waive_fee|kitchen_told,
 *   tableIds?, chargeFee?, allowShort?, patch? }
 * -> { reservation, visit?, outcome? }
 * update: patch { startsAt?, partySize?, ..., overridePacing?, withoutTable? }. A size / time no
 * table fits answers 409 SLOT_TAKEN (reason no_table / party_too_large); the host may then send
 * withoutTable: true to save it with no table and pick one at seating (X2).
 */
export async function PATCH(req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readJson<ReservationActionBody>(req);
    return ok(reservationAction(getStore(), id, body));
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("PATCH");
export const POST = methodNotAllowed("PATCH");
export const PUT = methodNotAllowed("PATCH");
export const DELETE = methodNotAllowed("PATCH");
