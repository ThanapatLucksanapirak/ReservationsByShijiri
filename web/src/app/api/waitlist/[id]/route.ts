import { waitlistAction } from "@/lib/server/commands";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { WaitlistActionBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** PATCH /api/waitlist/[id] { action: notify|seat|leave|requeue|update, tableIds?, allowShort?, reason?, patch? } -> { entry, visit? } */
export async function PATCH(req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readJson<WaitlistActionBody>(req);
    return ok(waitlistAction(getStore(), id, body));
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("PATCH");
export const POST = methodNotAllowed("PATCH");
export const PUT = methodNotAllowed("PATCH");
export const DELETE = methodNotAllowed("PATCH");
