import { handle, ok, methodNotAllowed } from "@/lib/server/http";
import { publicLocations } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** GET /api/public/locations -> { locations: PublicLocation[] } */
export async function GET() {
  return handle(() => ok({ locations: publicLocations(getStore()) }));
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const POST = methodNotAllowed("GET");
export const PUT = methodNotAllowed("GET");
export const PATCH = methodNotAllowed("GET");
export const DELETE = methodNotAllowed("GET");
