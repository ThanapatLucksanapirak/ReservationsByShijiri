"use client";

/**
 * Tiny shared store for the "Mock text sent - see Demo outbox" hint, so a text
 * sent from the walk-in sheet (top bar) also shows in the waitlist panel (rail).
 */
import { useSyncExternalStore } from "react";

export interface MockHint {
  id: number;
  /** "Mock text to Tanaka: added to the waitlist" */
  text: string;
}

let current: MockHint | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const l of [...listeners]) l();
}

export function showMockHint(text: string): void {
  current = { id: ++seq, text };
  emit();
}

export function dismissMockHint(): void {
  current = null;
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useMockHint(): MockHint | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
