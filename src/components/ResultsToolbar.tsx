"use client";

import type { SearchResponse } from "@/lib/types";
import { BookmarkIcon, DownloadIcon, FilterIcon, GridIcon, ListIcon } from "./Icons";
import { MedianSummary } from "./States";

interface ResultsToolbarProps {
  data: SearchResponse;
  view: "grid" | "list";
  activeCount: number;
  saved: boolean;
  busy: boolean;
  onView: (view: "grid" | "list") => void;
  onSave: () => void;
  onExport: () => void;
  onOpenFilters: () => void;
}

export function ResultsToolbar({
  data,
  view,
  activeCount,
  saved,
  busy,
  onView,
  onSave,
  onExport,
  onOpenFilters,
}: ResultsToolbarProps) {
  const { counts } = data;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
      <p className="price flex flex-wrap items-center gap-x-1.5 text-[11.5px] leading-relaxed text-ink" aria-live="polite">
        <span>
          {counts.ebay} eBay {counts.ebay === 1 ? "listing" : "listings"}
        </span>
        <span className="text-line-strong">·</span>
        <span>
          {counts.web} web {counts.web === 1 ? "result" : "results"}
        </span>
        <span className="text-line-strong">·</span>
        <MedianSummary data={data} />
        {busy ? <span className="ml-1 text-accent">updating…</span> : null}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className="btn lg:hidden" onClick={onOpenFilters}>
          <FilterIcon width={14} height={14} />
          Filters{activeCount > 0 ? ` · ${activeCount}` : ""}
        </button>
        <button type="button" className="btn" onClick={onSave} disabled={saved}>
          <BookmarkIcon width={14} height={14} />
          {saved ? "Saved" : "Save search"}
        </button>
        <button type="button" className="btn" onClick={onExport} disabled={data.listings.length === 0}>
          <DownloadIcon width={14} height={14} />
          CSV
        </button>
        <div className="flex overflow-hidden rounded-lg border border-line-strong bg-surface" role="group" aria-label="Result layout">
          <button
            type="button"
            aria-pressed={view === "grid"}
            aria-label="Grid view"
            onClick={() => onView("grid")}
            className={`px-2 py-1.5 ${view === "grid" ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
          >
            <GridIcon width={15} height={15} />
          </button>
          <button
            type="button"
            aria-pressed={view === "list"}
            aria-label="List view"
            onClick={() => onView("list")}
            className={`border-l border-line px-2 py-1.5 ${view === "list" ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
          >
            <ListIcon width={15} height={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
