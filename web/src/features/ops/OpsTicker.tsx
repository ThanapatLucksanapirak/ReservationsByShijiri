"use client";

import { useEffect } from "react";
import { useServerClock } from "@/lib/client";
import { runTick } from "./tick";

export const TICK_INTERVAL_MS = 5000;

/**
 * Invisible. Runs the time-rule engine on the server every ~5 s while a staff
 * page is open (paused while the tab is hidden) and right after any change of
 * the demo clock. Rendered once by StaffShell.
 */
export function OpsTicker() {
  const clock = useServerClock();
  const clockKey = clock ? `${clock.isReal ? "real" : "demo"}:${clock.offsetMs}` : null;

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void runTick();
    }, TICK_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void runTick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (clockKey === null) return;
    const t = setTimeout(() => void runTick({ fresh: true }), 150);
    return () => clearTimeout(t);
  }, [clockKey]);

  return null;
}
