import { saveConfig } from "@/lib/server/commands";
import { handle, ok, readJson, type RouteContext, methodNotAllowed } from "@/lib/server/http";
import { getConfig, getStore } from "@/lib/server/store";
import type { ConfigUpdateBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** GET /api/locations/[id]/config -> { config: LocationConfig } */
export async function GET(_req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return ok({ config: getConfig(getStore(), id) });
  });
}

/**
 * PUT /api/locations/[id]/config
 * Any of { areas, tables, combinations, servicePeriods, turnTimeRules, bookingRules, paymentRules }.
 * A present list REPLACES that section; bookingRules is merged. -> { config }
 * 400 VALIDATION (details.fields) · 409 CONFLICT (details.blocked) when a removed table still has bookings.
 */
export async function PUT(req: Request, ctx: RouteContext<"id">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readJson<ConfigUpdateBody>(req);
    return ok({ config: saveConfig(getStore(), id, body) });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET, PUT");
export const PATCH = methodNotAllowed("GET, PUT");
export const DELETE = methodNotAllowed("GET, PUT");
