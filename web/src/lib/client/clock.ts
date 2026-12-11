"use client";

/**
 * The demo clock on the client. The server sends its "now"; we keep the
 * difference to this device's clock (skew), so every screen shows the same
 * demo time even if the tablet's own clock is off.
 */
import { useMemo, useSyncExternalStore } from "react";
import type { DemoClock } from "@/lib/domain/types";
import { apiGet } from "./api";

interface ClockState {
  clock: DemoClock | null;
  /** serverNow - Date.now() at the moment the clock arrived. */
  skewMs: number;
  version: number;
}

let state: ClockState = { clock: null, skewMs: 0, version: 0 };
const listeners = new Set<() => void>();
let ticker: ReturnType<typeof setInterval> | null = null;
let tick = 0;
let fetching = false;

function notify(): void {
  for (const l of [...listeners]) l();
}

/** Called with every clock the server sends (snapshots, clock endpoint, actions). */
export function setServerClock(clock: DemoClock): void {
  const skewMs = Date.parse(clock.now) - Date.now();
  // Ignore jitter under 1.5 s so the ticking second does not jump around.
  const same =
    state.clock !== null &&
    state.clock.isReal === clock.isReal &&
    state.clock.offsetMs === clock.offsetMs &&
    Math.abs(skewMs - state.skewMs) < 1500;
  if (same) return;
  state = { clock, skewMs, version: state.version + 1 };
  tick = floorSecond(Date.now() + skewMs);
  notify();
}

/** Demo-clock "now" in epoch ms (0 until the clock has been synced). */
export function serverNowMs(): number {
  return state.clock ? Date.now() + state.skewMs : 0;
}
export function isClockReady(): boolean {
  return state.clock !== null;
}

export async function syncClock(): Promise<DemoClock | null> {
  if (fetching) return state.clock;
  fetching = true;
  try {
    const res = await apiGet<{ clock: DemoClock }>("/api/demo/clock");
    setServerClock(res.clock);
    return res.clock;
  } catch {
    return state.clock;
  } finally {
    fetching = false;
  }
}

const floorSecond = (ms: number) => Math.floor(ms / 1000) * 1000;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!state.clock) void syncClock();
  if (!ticker) {
    ticker = setInterval(() => {
      if (!state.clock) return;
      const next = floorSecond(Date.now() + state.skewMs);
      if (next !== tick) {
        tick = next;
        notify();
      }
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  };
}

function getTick(): number {
  if (!state.clock) return 0;
  if (tick === 0) tick = floorSecond(Date.now() + state.skewMs);
  return tick;
}
const getServerTick = () => 0;

/**
 * Demo-clock "now", ticking every second.
 * Until the clock is synced with the server (first paint / SSR) it is
 * `new Date(0)`: check `useClockReady()` or render times only once your data
 * has loaded (a loaded snapshot always means the clock is synced).
 */
export function useNow(): Date {
  const t = useSyncExternalStore(subscribe, getTick, getServerTick);
  return useMemo(() => new Date(t), [t]);
}

/** Same as useNow() but only changes once a minute (cheaper for big lists). */
export function useNowMinute(): Date {
  const getMinute = () => Math.floor(getTick() / 60_000) * 60_000;
  const t = useSyncExternalStore(subscribe, getMinute, getServerTick);
  return useMemo(() => new Date(t), [t]);
}

export function useClockReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.clock !== null,
    () => false,
  );
}

function subscribeClock(listener: () => void): () => void {
  listeners.add(listener);
  if (!state.clock) void syncClock();
  return () => listeners.delete(listener);
}
let lastClockVersion = -1;
let lastClock: DemoClock | null = null;
function getClock(): DemoClock | null {
  if (lastClockVersion !== state.version) {
    lastClockVersion = state.version;
    lastClock = state.clock;
  }
  return lastClock;
}

/** The last clock the server sent (offset, isReal). `now` inside it is the server time at that moment: use useNow() for a live value. */
export function useServerClock(): DemoClock | null {
  return useSyncExternalStore(subscribeClock, getClock, () => null);
}
