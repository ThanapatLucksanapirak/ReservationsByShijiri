import { createLocation } from "@/lib/server/commands";
import { handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { LocationCreateBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** GET /api/locations -> { locations: Location[] } (staff: includes inactive) */
export async function GET() {
  return handle(() => ok({ locations: getStore().locations }));
}

/** POST /api/locations { name, address?, phone?, timeZone?, blurb? } -> 201 { location } (mock, default layout) */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<LocationCreateBody>(req);
    return ok({ location: createLocation(getStore(), body) }, 201);
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const PUT = methodNotAllowed("GET, POST");
export const PATCH = methodNotAllowed("GET, POST");
export const DELETE = methodNotAllowed("GET, POST");
