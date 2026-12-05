"use client";

import { useSyncExternalStore } from "react";

/**
 * One shared clock for every countdown and timestamp. Returns 0 during SSR and
 * the hydration pass, then the current time once subscribed, so server and
 * first client markup always match.
 */
const TICK_MS = 10_000;

let current = 0;
let timer: number | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (current === 0) current = Date.now();
  if (timer === null) {
    timer = window.setInterval(() => {
      current = Date.now();
      for (const notify of listeners) notify();
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };
}

const getSnapshot = () => current;
const getServerSnapshot = () => 0;

export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
