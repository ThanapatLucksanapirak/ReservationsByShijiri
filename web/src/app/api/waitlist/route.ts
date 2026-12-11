import { addToWaitlist } from "@/lib/server/commands";
import { handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { WaitlistAddBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** POST /api/waitlist { locationId, name, phone?, partySize, notes?, smsConsent } -> 201 { entry } */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<WaitlistAddBody>(req);
    return ok({ entry: addToWaitlist(getStore(), body) }, 201);
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const GET = methodNotAllowed("POST");
export const PUT = methodNotAllowed("POST");
export const PATCH = methodNotAllowed("POST");
export const DELETE = methodNotAllowed("POST");
