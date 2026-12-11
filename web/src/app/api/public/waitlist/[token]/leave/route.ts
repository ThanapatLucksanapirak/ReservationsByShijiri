import { waitlistAction } from "@/lib/server/commands";
import { handle, ok, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { findWaitlistByToken, toPublicWaitlistStatus } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** POST /api/public/waitlist/[token]/leave -> { waitlist: PublicWaitlistStatus } */
export async function POST(_req: Request, ctx: RouteContext<"token">) {
  return handle(async () => {
    const { token } = await ctx.params;
    const store = getStore();
    const found = findWaitlistByToken(store, token);
    const { entry } = waitlistAction(store, found.id, { action: "leave", reason: "guest_cancelled" }, { actor: "guest" });
    return ok({ waitlist: toPublicWaitlistStatus(store, entry) });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
