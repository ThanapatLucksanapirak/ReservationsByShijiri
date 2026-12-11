import { cancelReservation } from "@/lib/server/commands";
import { handle, ok, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { findReservationByToken, toPublicReservation } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** POST /api/public/reservations/[token]/cancel -> { reservation: PublicReservation, outcome: CancellationOutcome } */
export async function POST(_req: Request, ctx: RouteContext<"token">) {
  return handle(async () => {
    const { token } = await ctx.params;
    const store = getStore();
    const found = findReservationByToken(store, token);
    const { reservation, outcome } = cancelReservation(store, found.id, { actor: "guest" });
    return ok({ reservation: toPublicReservation(store, reservation), outcome });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
