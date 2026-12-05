/**
 * Client-only persistence for saved searches, recent searches and the view
 * preference. Backed by localStorage; no accounts, no server database.
 *
 * Values are read when React subscribes, not during render, so server and
 * client hydration markup agree and no effect-based setState is needed.
 */
import type { FilterOverrides, SearchPlan } from "./types";

const RECENT_KEY = "scour.recent.v1";
const SAVED_KEY = "scour.saved.v1";
const VIEW_KEY = "scour.view.v1";

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  overrides: FilterOverrides;
  plan: SearchPlan | null;
  savedAt: number;
}

export interface PersistentStore<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
  ensure: () => void;
  set: (next: T) => void;
}

function createPersistentStore<T>(
  key: string,
  fallback: T,
  parse: (value: unknown) => T | null,
): PersistentStore<T> {
  let value = fallback;
  let hydrated = false;
  const listeners = new Set<() => void>();

  function ensure() {
    if (hydrated || typeof window === "undefined") return;
    hydrated = true;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return;
      const parsed = parse(JSON.parse(raw) as unknown);
      if (parsed !== null) value = parsed;
    } catch {
      // Unreadable or full storage: keep the in-memory fallback.
    }
  }

  return {
    subscribe(listener) {
      ensure();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => value,
    ensure,
    set(next) {
      value = next;
      hydrated = true;
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Persistence is best effort; the current tab still works.
      }
      for (const listener of listeners) listener();
    },
  };
}

function parseRecent(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === "string").slice(0, 8);
}

function isSavedSearch(value: unknown): value is SavedSearch {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.query === "string" &&
    typeof candidate.savedAt === "number"
  );
}

function parseSaved(value: unknown): SavedSearch[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter(isSavedSearch).slice(0, 25);
}

function parseView(value: unknown): "grid" | "list" | null {
  return value === "list" || value === "grid" ? value : null;
}

export const NO_RECENT: string[] = [];
export const NO_SAVED: SavedSearch[] = [];

export const recentStore = createPersistentStore<string[]>(RECENT_KEY, NO_RECENT, parseRecent);
export const savedStore = createPersistentStore<SavedSearch[]>(SAVED_KEY, NO_SAVED, parseSaved);
export const viewStore = createPersistentStore<"grid" | "list">(VIEW_KEY, "grid", parseView);

export function addRecent(query: string): void {
  recentStore.ensure();
  const current = recentStore.getSnapshot();
  recentStore.set([query, ...current.filter((item) => item !== query)].slice(0, 8));
}

export function removeRecent(query: string): void {
  recentStore.ensure();
  recentStore.set(recentStore.getSnapshot().filter((item) => item !== query));
}

export function saveSearch(entry: SavedSearch): void {
  savedStore.ensure();
  savedStore.set([entry, ...savedStore.getSnapshot()].slice(0, 25));
}

export function deleteSaved(id: string): void {
  savedStore.ensure();
  savedStore.set(savedStore.getSnapshot().filter((item) => item.id !== id));
}

export function persistView(view: "grid" | "list"): void {
  viewStore.set(view);
}
