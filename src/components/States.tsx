"use client";

import type { ApiErrorBody, FilterOverrides, SearchPlan, SearchResponse, SourceReason } from "@/lib/types";
import { formatClock, formatMoney } from "@/lib/format";
import { emptySuggestions } from "@/lib/filters";
import { ArrowIcon } from "./Icons";

const REASON_TEXT: Record<SourceReason, string> = {
  "not-configured": "not configured",
  timeout: "timed out",
  auth: "credentials rejected",
  "rate-limit": "quota exhausted",
  upstream: "upstream error",
  network: "network error",
  disabled: "disabled",
};

export function ConfigBanner({ ebay, web }: { ebay: boolean; web: boolean }) {
  if (ebay && web) return null;

  const missing = [
    !ebay ? "EBAY_CLIENT_ID + EBAY_CLIENT_SECRET" : null,
    !web ? "WEB_SEARCH_API_KEY" : null,
  ].filter((value): value is string => value !== null);

  return (
    <div className="border-b border-line bg-accent-soft">
      <div className="shell py-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="label text-accent-ink">Degraded mode</span>
          <p className="max-w-[96ch] text-[13px] leading-relaxed text-ink">
            Live sources are not connected — searches will explain the failure instead of inventing listings.
          </p>
        </div>
        <p className="mt-0.5 max-w-[140ch] text-[11.5px] leading-relaxed text-muted">
          Add <span className="font-mono text-[11px]">{missing.join(" and ")}</span> in your host&apos;s environment
          variables, then redeploy.
        </p>
      </div>
    </div>
  );
}

export function SkeletonResults({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden className="mt-3">
      <div className="mb-3 h-4 w-64 rounded skeleton" />
      <div className="results-grid">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="card">
            <div className="skeleton aspect-[4/3] w-full" />
            <div className="space-y-2 p-3">
              <div className="h-3 w-20 rounded skeleton" />
              <div className="h-3 w-full rounded skeleton" />
              <div className="h-3 w-2/3 rounded skeleton" />
              <div className="h-6 w-24 rounded skeleton" />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-center text-[12px] text-muted" role="status">
        Searching eBay and the web…
      </p>
    </div>
  );
}

export function ErrorPanel({
  error,
  onRetry,
  busy,
}: {
  error: ApiErrorBody["error"];
  onRetry: () => void;
  busy: boolean;
}) {
  return (
    <div role="alert" className="mt-4 max-w-3xl rounded-xl border border-line-strong bg-surface p-5">
      <p className="label text-accent">Search failed</p>
      <h2 className="mt-2 text-[18px] font-semibold tracking-[-0.01em]">No results to show — and no pretending otherwise</h2>
      <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted">{error.message}</p>

      {error.sources && error.sources.length > 0 ? (
        <ul className="mt-3 space-y-1 border-l-2 border-line-strong pl-3 text-[12px] text-muted">
          {error.sources.map((source) => (
            <li key={source.source}>
              <span className="font-medium text-ink">{source.source === "ebay" ? "eBay" : "Web search"}</span>:{" "}
              {source.ok ? "responded" : REASON_TEXT[source.reason ?? "upstream"]}
              {source.message ? ` — ${source.message}` : ""}
            </li>
          ))}
        </ul>
      ) : null}

      <button type="button" onClick={onRetry} disabled={busy} className="btn btn-primary mt-4">
        {busy ? "Retrying…" : "Retry search"}
      </button>
    </div>
  );
}

export function InlineError({
  message,
  onRetry,
  busy,
}: {
  message: string;
  onRetry: () => void;
  busy: boolean;
}) {
  return (
    <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-line-strong bg-accent-soft/60 px-3 py-2 text-[12.5px]">
      <span className="text-ink">{message} Previous results are still shown below.</span>
      <button type="button" onClick={onRetry} disabled={busy} className="text-[12px] font-medium text-accent underline underline-offset-2">
        {busy ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}

export function EmptyPanel({
  plan,
  onPatch,
}: {
  plan: SearchPlan;
  onPatch: (patch: FilterOverrides) => void;
}) {
  const suggestions = emptySuggestions(plan);

  return (
    <div className="mt-4 rounded-xl border border-line bg-surface p-6">
      <p className="label">0 listings</p>
      <h2 className="mt-2 text-[19px] font-semibold tracking-[-0.01em]">
        Nothing live matched “{plan.keywords}”
      </h2>
      <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted">
        The sources answered — they just had no listings for this combination. Two quick ways to widen the net:
      </p>
      <div className="mt-4 flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap">
        {suggestions.map((suggestion) => (
          <button key={suggestion.label} type="button" className="btn" onClick={() => onPatch(suggestion.patch)}>
            {suggestion.label}
            <ArrowIcon width={14} height={14} />
          </button>
        ))}
      </div>
      <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
        Nothing is cached or fabricated to fill this space. Listings appear and disappear constantly on eBay.
      </p>
    </div>
  );
}

export function ResultsBanner({ data }: { data: SearchResponse }) {
  const messages: string[] = [];

  if (data.demo) {
    messages.push("DEMO DATA — these cards are generated locally, not real listings. Set eBay keys to see live results.");
  }
  for (const report of data.sources) {
    if (data.demo) break;
    if (report.source === "web" && !report.configured) {
      messages.push(
        "eBay only: WEB_SEARCH_API_KEY is not set, so no web results were searched. Add the key and redeploy to include them.",
      );
    } else if (report.source === "ebay" && !report.configured) {
      messages.push(
        "eBay is not connected: EBAY_CLIENT_ID and EBAY_CLIENT_SECRET are missing, so no eBay results were searched.",
      );
    } else if (!report.ok) {
      messages.push(
        `${report.source === "ebay" ? "eBay" : "Web search"} ${REASON_TEXT[report.reason ?? "upstream"]}: ${report.message ?? "no response"}`,
      );
    }
  }
  if (data.cached) {
    messages.push(`Served from the 60-second cache. Data fetched at ${formatClock(data.fetchedAt)}.`);
  }

  if (messages.length === 0) return null;

  return (
    <div
      className={`mt-3 rounded-lg border-l-2 px-3 py-2 ${
        data.demo ? "border-accent bg-accent-soft" : "border-line-strong bg-sunk/70"
      }`}
      role="status"
    >
      <ul className="space-y-1">
        {messages.map((message) => (
          <li key={message} className="text-[12px] leading-relaxed text-ink">
            {message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MedianSummary({ data }: { data: SearchResponse }) {
  if (data.median === null) {
    return (
      <span className="text-faint">
        median unavailable · {data.comparableCount} comparable {data.comparableCount === 1 ? "price" : "prices"}
      </span>
    );
  }
  return (
    <span>
      median {formatMoney(data.median, data.plan.currency)}
      <span className="text-faint"> · {data.comparableCount} comparables</span>
    </span>
  );
}
