import { setDemoClock } from "@/lib/server/commands";
import { handle, ok, readJson, methodNotAllowed } from "@/lib/server/http";
import { demoClock } from "@/lib/server/queries";
import { getStore } from "@/lib/server/store";
import type { DemoClockBody } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** GET /api/demo/clock -> { clock: DemoClock, version } */
export async function GET() {
  return handle(() => {
    const store = getStore();
    return ok({ clock: demoClock(store), version: store.version });
  });
}

/** POST /api/demo/clock { setTo? | advanceMin? | useRealTime?: true } -> { clock: DemoClock, version } */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<DemoClockBody>(req);
    const store = getStore();
    const clock = setDemoClock(store, body);
    return ok({ clock, version: store.version });
  });
}

/** Unsupported methods answer 405 with the JSON error envelope. */
export const PUT = methodNotAllowed("GET, POST");
export const PATCH = methodNotAllowed("GET, POST");
export const DELETE = methodNotAllowed("GET, POST");
