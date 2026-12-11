import { releaseHold } from "@/lib/server/commands";
import { invalid } from "@/lib/server/errors";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { HoldActionBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** PATCH /api/holds/[id] { action: "release" } -> { hold } */
export async function PATCH(req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readJson<HoldActionBody>(req);
    if (body.action !== "release") throw invalid("action", 'Action must be "release".');
    return ok({ hold: releaseHold(getStore(), id, { by: "staff", role: body.role ?? null }) });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("PATCH");
export const POST = methodNotAllowed("PATCH");
export const PUT = methodNotAllowed("PATCH");
export const DELETE = methodNotAllowed("PATCH");
