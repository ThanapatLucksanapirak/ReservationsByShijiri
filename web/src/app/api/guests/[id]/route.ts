import { updateGuest } from "@/lib/server/commands";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { guestProfile } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";
import type { GuestPatch, StaffRole } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** GET /api/guests/[id] -> GuestProfile (guest + reservations + visits + waitlist, all locations) */
export async function GET(_req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return ok(guestProfile(getStore(), id));
  });
}

/** PATCH /api/guests/[id] { firstName?, lastName?, phone?, email?, tags?, notes?, smsConsent? } -> { guest } */
export async function PATCH(req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readJson<GuestPatch & { role?: StaffRole }>(req);
    return ok({ guest: updateGuest(getStore(), id, body, body.role ?? null) });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET, PATCH");
export const PUT = methodNotAllowed("GET, PATCH");
export const DELETE = methodNotAllowed("GET, PATCH");
