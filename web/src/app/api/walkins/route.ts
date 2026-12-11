import { seatWalkIn } from "@/lib/server/commands";
import { handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { WalkInBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** POST /api/walkins { locationId, partySize, tableIds, name?, guestId?, allowShort? } -> 201 { visit } */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<WalkInBody>(req);
    return ok({ visit: seatWalkIn(getStore(), body) }, 201);
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
