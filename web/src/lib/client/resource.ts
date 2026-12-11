"use client";

/**
 * Tiny shared data cache (no external library).
 * One Resource per key; many components subscribing to the same key share one
 * fetch and one poll timer. Polling pauses while the tab is hidden. Every
 * action calls invalidateAll(), which refetches everything on screen at once.
 */
import { useCallback, useSyncExternalStore } from "react";

export interface ResourceState<T> {
  data: T | undefined;
  error: Error | undefined;
  isLoading: boolean;
}

/** Return this from a fetcher to say "nothing changed" (HTTP 304). */
export const NOT_MODIFIED = Symbol("not-modified");
export type Fetcher<T> = (previous: T | undefined) => Promise<T | typeof NOT_MODIFIED>;

interface Resource<T> {
  key: string;
  state: ResourceState<T>;
  listeners: Set<() => void>;
  fetcher: Fetcher<T>;
  pollMs: number;
  timer: ReturnType<typeof setInterval> | null;
  inflight: Promise<void> | null;
  again: boolean;
}

const IDLE: ResourceState<never> = Object.freeze({ data: undefined, error: undefined, isLoading: false });
const LOADING: ResourceState<never> = Object.freeze({ data: undefined, error: undefined, isLoading: true });

const resources = new Map<string, Resource<unknown>>();
let visibilityHooked = false;

function isHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function emit(r: Resource<unknown>): void {
  for (const l of [...r.listeners]) l();
}

function run(r: Resource<unknown>): Promise<void> {
  if (r.inflight) {
    // A request is already flying and may carry stale data: go again right after it.
    r.again = true;
    return r.inflight;
  }
  const p = (async () => {
    try {
      const result = await r.fetcher(r.state.data);
      if (result === NOT_MODIFIED) {
        if (r.state.error || r.state.isLoading) r.state = { data: r.state.data, error: undefined, isLoading: false };
        else return;
      } else {
        r.state = { data: result, error: undefined, isLoading: false };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      r.state = { data: r.state.data, error: err instanceof Error ? err : new Error(String(err)), isLoading: false };
    }
    emit(r);
  })().finally(() => {
    r.inflight = null;
    if (r.again) {
      r.again = false;
      if (r.listeners.size > 0) void run(r);
    }
  });
  r.inflight = p;
  return p;
}

function startTimer(r: Resource<unknown>): void {
  if (r.timer || r.pollMs <= 0 || isHidden()) return;
  r.timer = setInterval(() => void run(r), r.pollMs);
}
function stopTimer(r: Resource<unknown>): void {
  if (r.timer) clearInterval(r.timer);
  r.timer = null;
}

function hookVisibility(): void {
  if (visibilityHooked || typeof document === "undefined") return;
  visibilityHooked = true;
  document.addEventListener("visibilitychange", () => {
    for (const r of resources.values()) {
      if (r.listeners.size === 0) continue;
      if (isHidden()) stopTimer(r);
      else {
        void run(r);
        startTimer(r);
      }
    }
  });
}

function ensure<T>(key: string, fetcher: Fetcher<T>, pollMs: number): Resource<T> {
  let r = resources.get(key) as Resource<T> | undefined;
  if (!r) {
    r = { key, state: LOADING, listeners: new Set(), fetcher, pollMs, timer: null, inflight: null, again: false };
    resources.set(key, r as Resource<unknown>);
  } else {
    r.fetcher = fetcher;
    if (pollMs > 0 && (r.pollMs <= 0 || pollMs < r.pollMs)) r.pollMs = pollMs;
  }
  return r;
}

function subscribe<T>(key: string, fetcher: Fetcher<T>, pollMs: number, listener: () => void): () => void {
  hookVisibility();
  const r = ensure(key, fetcher, pollMs) as Resource<unknown>;
  r.listeners.add(listener);
  if (r.listeners.size === 1) {
    void run(r); // stale-while-revalidate: cached data shows at once, then refreshes
    startTimer(r);
  }
  return () => {
    r.listeners.delete(listener);
    if (r.listeners.size === 0) stopTimer(r);
  };
}

/** Refetch one key now (if anything is subscribed to it). */
export function refreshResource(key: string): Promise<void> {
  const r = resources.get(key);
  if (!r || r.listeners.size === 0) return Promise.resolve();
  return run(r);
}

/** Refetch everything that is on screen. Called after every action. */
export function invalidateAll(): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const r of resources.values()) if (r.listeners.size > 0) jobs.push(run(r));
  return Promise.all(jobs).then(() => undefined);
}

/** Read the cached value of a key without subscribing. */
export function peekResource<T>(key: string): T | undefined {
  return resources.get(key)?.state.data as T | undefined;
}

/** Test helper: forget everything. */
export function clearResources(): void {
  for (const r of resources.values()) stopTimer(r);
  resources.clear();
}

export interface UseResourceResult<T> extends ResourceState<T> {
  refresh: () => Promise<void>;
}

const noopSubscribe = () => () => {};

/**
 * Subscribe to a keyed resource. `key = null` means "not ready" (idle).
 * The fetcher of the most recent render is used.
 */
export function useResource<T>(key: string | null, fetcher: Fetcher<T>, pollMs = 0): UseResourceResult<T> {
  const sub = useCallback(
    (listener: () => void) => (key === null ? noopSubscribe() : subscribe(key, fetcher, pollMs, listener)),
    // The fetcher is derived from the key by every caller in hooks.ts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, pollMs],
  );
  const getSnapshot = useCallback((): ResourceState<T> => {
    if (key === null) return IDLE;
    return (resources.get(key)?.state as ResourceState<T> | undefined) ?? LOADING;
  }, [key]);
  const getServerSnapshot = useCallback((): ResourceState<T> => (key === null ? IDLE : LOADING), [key]);
  const state = useSyncExternalStore(sub, getSnapshot, getServerSnapshot);
  const refresh = useCallback(() => (key === null ? Promise.resolve() : refreshResource(key)), [key]);
  return { data: state.data, error: state.error, isLoading: state.isLoading, refresh };
}
