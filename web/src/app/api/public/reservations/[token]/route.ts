import { modifyPublicReservation } from "@/lib/server/commands";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { findReservationByToken, toPublicReservation } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";
import type { PublicModifyReservationBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** GET /api/public/reservations/[token] -> PublicReservation */
export async function GET(_req: Request, ctx: RouteContext<"token">) {
  return handle(async () => {
    const { token } = await ctx.params;
    const store = getStore();
    return ok(toPublicReservation(store, findReservationByToken(store, token)));
  });
}

/** PATCH /api/public/reservations/[token] { startsAt?, partySize?, notes?, dietary?, occasion? } -> { reservation } */
export async function PATCH(req: Request, ctx: RouteContext<"token">) {
  return handle(async () => {
    const { token } = await ctx.params;
    const body = await readJson<PublicModifyReservationBody>(req);
    const store = getStore();
    const reservation = modifyPublicReservation(store, findReservationByToken(store, token), body);
    return ok({ reservation: toPublicReservation(store, reservation) });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET, PATCH");
export const PUT = methodNotAllowed("GET, PATCH");
export const DELETE = methodNotAllowed("GET, PATCH");
