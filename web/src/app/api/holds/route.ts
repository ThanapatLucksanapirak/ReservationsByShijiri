import { createHold } from "@/lib/server/commands";
import { handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { HoldCreateBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** POST /api/holds { locationId, tableId, reason, startsAt, endsAt } -> 201 { hold } (409 CONFLICT if the table is booked) */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<HoldCreateBody>(req);
    return ok({ hold: createHold(getStore(), body) }, 201);
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
