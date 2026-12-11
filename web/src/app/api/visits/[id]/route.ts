import { visitAction } from "@/lib/server/commands";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { VisitActionBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** PATCH /api/visits/[id] { action: finish|move|extend, tableIds?, minutes?, allowShort? } -> { visit } */
export async function PATCH(req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readJson<VisitActionBody>(req);
    return ok({ visit: visitAction(getStore(), id, body) });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("PATCH");
export const POST = methodNotAllowed("PATCH");
export const PUT = methodNotAllowed("PATCH");
export const DELETE = methodNotAllowed("PATCH");
