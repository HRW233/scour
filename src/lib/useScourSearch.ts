"use client";

import { useCallback, useRef, useState } from "react";
import type { ApiErrorBody, FilterOverrides, Listing, SearchPlan, SearchResponse } from "./types";
import { API_BASE } from "./apiBase";

export type SearchMode = "new" | "refine" | "page";
export type SearchStatus = "idle" | "loading" | "refreshing" | "ready" | "error";

export interface RunParams {
  query: string;
  overrides: FilterOverrides;
  page: number;
  mode: SearchMode;
}

export interface UseSearchResult {
  data: SearchResponse | null;
  error: ApiErrorBody["error"] | null;
  /** The parsed plan returned with a failed search, so chips can still show. */
  errorPlan: SearchPlan | null;
  status: SearchStatus;
  run: (params: RunParams) => Promise<void>;
  retry: () => void;
  reset: () => void;
}

function isSearchResponse(value: unknown): value is SearchResponse {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return Array.isArray(candidate.listings) && typeof candidate.plan === "object" && candidate.plan !== null;
}

function readPlan(payload: unknown): SearchPlan | null {
  if (typeof payload !== "object" || payload === null) return null;
  const candidate = (payload as { plan?: unknown }).plan;
  if (typeof candidate !== "object" || candidate === null) return null;
  const plan = candidate as SearchPlan;
  return typeof plan.keywords === "string" && Array.isArray(plan.conditions) ? plan : null;
}

function readError(payload: unknown, status: number): ApiErrorBody["error"] {
  if (typeof payload === "object" && payload !== null && "error" in payload) {
    const body = payload as ApiErrorBody;
    if (body.error && typeof body.error.message === "string") return body.error;
  }
  if (status === 429) {
    return {
      code: "rate_limited",
      message: "Too many searches in a minute. Give it a few seconds and retry.",
      retryable: true,
    };
  }
  return {
    code: "internal",
    message: "SCOUR could not complete that search. Please retry.",
    retryable: true,
  };
}

function countSources(listings: Listing[]): SearchResponse["counts"] {
  const ebay = listings.filter((listing) => listing.source === "ebay").length;
  return { ebay, web: listings.length - ebay, total: listings.length };
}

export function useScourSearch(): UseSearchResult {
  const [data, setData] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<ApiErrorBody["error"] | null>(null);
  const [errorPlan, setErrorPlan] = useState<SearchPlan | null>(null);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const abortRef = useRef<AbortController | null>(null);
  const lastParams = useRef<RunParams | null>(null);

  const run = useCallback(async (params: RunParams) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastParams.current = params;

    setStatus(params.mode === "new" ? "loading" : "refreshing");
    setError(null);
    setErrorPlan(null);

    try {
      const response = await fetch(`${API_BASE}/api/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: params.query,
          page: params.page,
          overrides: params.overrides,
        }),
        signal: controller.signal,
      });

      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setError(readError(payload, response.status));
        setErrorPlan(readPlan(payload));
        setStatus("error");
        return;
      }

      if (!isSearchResponse(payload)) {
        setError({
          code: "internal",
          message: "SCOUR got an unexpected response from the server. Please retry.",
          retryable: true,
        });
        setStatus("error");
        return;
      }

      setData((previous) => {
        if (params.mode !== "page" || !previous) return payload;
        const seen = new Set(previous.listings.map((listing) => listing.id));
        const merged = [...previous.listings, ...payload.listings.filter((listing) => !seen.has(listing.id))];
        return {
          ...previous,
          listings: merged,
          counts: countSources(merged),
          page: payload.page,
          hasMore: payload.hasMore,
          sources: payload.sources,
          fetchedAt: payload.fetchedAt,
        };
      });
      setStatus("ready");
    } catch (caught) {
      if (controller.signal.aborted) return;
      if (caught instanceof DOMException && caught.name === "AbortError") return;
      setError({
        code: "internal",
        message: "Could not reach SCOUR. Check your connection and retry.",
        retryable: true,
      });
      setStatus("error");
    }
  }, []);

  const retry = useCallback(() => {
    if (lastParams.current) void run(lastParams.current);
  }, [run]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    lastParams.current = null;
    setData(null);
    setError(null);
    setErrorPlan(null);
    setStatus("idle");
  }, []);

  return { data, error, errorPlan, status, run, retry, reset };
}
