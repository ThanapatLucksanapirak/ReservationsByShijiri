import { handle, ok, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { findWaitlistByToken, toPublicWaitlistStatus } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** GET /api/public/waitlist/[token] -> PublicWaitlistStatus */
export async function GET(_req: Request, ctx: RouteContext<"token">) {
  return handle(async () => {
    const { token } = await ctx.params;
    const store = getStore();
    return ok(toPublicWaitlistStatus(store, findWaitlistByToken(store, token)));
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET");
export const PUT = methodNotAllowed("GET");
export const PATCH = methodNotAllowed("GET");
export const DELETE = methodNotAllowed("GET");
