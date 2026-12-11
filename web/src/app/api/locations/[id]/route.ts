import { updateLocation } from "@/lib/server/commands";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { LocationPatch, StaffRole } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** PATCH /api/locations/[id] { name?, address?, phone?, timeZone?, active?, blurb? } -> { location } */
export async function PATCH(req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readJson<LocationPatch & { role?: StaffRole }>(req);
    return ok({ location: updateLocation(getStore(), id, body, body.role ?? null) });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("PATCH");
export const POST = methodNotAllowed("PATCH");
export const PUT = methodNotAllowed("PATCH");
export const DELETE = methodNotAllowed("PATCH");
