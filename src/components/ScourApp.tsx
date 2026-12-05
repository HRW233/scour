"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { applyOverrides } from "@/lib/queryParse";
import type { FilterOverrides, Listing } from "@/lib/types";
import { SORTS, type SortKey } from "@/lib/types";
import { SORT_LABELS } from "@/lib/format";
import { activeFilterCount, CLEAR_ALL_FILTERS } from "@/lib/filters";
import {
  addRecent,
  deleteSaved,
  NO_RECENT,
  NO_SAVED,
  persistView,
  recentStore,
  removeRecent,
  saveSearch,
  savedStore,
  viewStore,
  type SavedSearch,
} from "@/lib/storage";
import { useScourSearch } from "@/lib/useScourSearch";
import { downloadCsv } from "@/lib/csv";
import { BookmarkIcon, CloseIcon, FilterIcon } from "./Icons";
import { DetailDrawer } from "./DetailDrawer";
import { FilterRail } from "./FilterRail";
import { Hero } from "./Hero";
import { PlanChips } from "./PlanChips";
import { ResultCard } from "./ResultCard";
import { ResultsToolbar } from "./ResultsToolbar";
import { SavedPanel } from "./SavedPanel";
import { SearchForm } from "./SearchForm";
import { StatusBar } from "./StatusBar";
import { ConfigBanner, EmptyPanel, ErrorPanel, InlineError, ResultsBanner, SkeletonResults } from "./States";

export function ScourApp() {
  const { data, error, errorPlan, status, run, retry, reset } = useScourSearch();
  const [query, setQuery] = useState("");
  const [overrides, setOverrides] = useState<FilterOverrides>({});
  const recent = useSyncExternalStore(recentStore.subscribe, recentStore.getSnapshot, () => NO_RECENT);
  const saved = useSyncExternalStore(savedStore.subscribe, savedStore.getSnapshot, () => NO_SAVED);
  const view = useSyncExternalStore(viewStore.subscribe, viewStore.getSnapshot, () => "grid" as const);
  const [savedOpen, setSavedOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [health, setHealth] = useState<{ ebay: boolean; web: boolean } | null>(null);

  const queryRef = useRef("");
  const filterTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const sortId = useId();

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: unknown) => {
        if (!active || typeof payload !== "object" || payload === null) return;
        const sources = (payload as { sources?: { ebay?: { configured?: unknown }; web?: { configured?: unknown } } }).sources;
        setHealth({ ebay: sources?.ebay?.configured === true, web: sources?.web?.configured === true });
      })
      .catch(() => {
        // A health check failure only hides the banner; searches still report their own state.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (filterTimer.current) window.clearTimeout(filterTimer.current);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!railOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setRailOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [railOpen]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const visiblePlan = useMemo(() => (data ? applyOverrides(data.plan, overrides) : null), [data, overrides]);
  // When every source fails we still show what SCOUR understood from the query.
  const failedPlan = useMemo(
    () => (!data && errorPlan ? applyOverrides(errorPlan, overrides) : null),
    [data, errorPlan, overrides],
  );
  const activeCount = visiblePlan ? activeFilterCount(visiblePlan) : 0;
  const busy = status === "loading" || status === "refreshing";
  const hasSearched = query.length > 0 || data !== null || error !== null;

  const startSearch = useCallback(
    (nextQuery: string, nextOverrides: FilterOverrides = {}) => {
      const trimmed = nextQuery.trim().replace(/\s+/g, " ");
      if (trimmed.length < 2) return;
      if (filterTimer.current) window.clearTimeout(filterTimer.current);
      queryRef.current = trimmed;
      setQuery(trimmed);
      setOverrides(nextOverrides);
      setSelected(null);
      setSavedOpen(false);
      setRailOpen(false);
      addRecent(trimmed);
      reset();
      void run({ query: trimmed, overrides: nextOverrides, page: 1, mode: "new" });
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [reset, run],
  );

  const patchFilters = useCallback(
    (patch: FilterOverrides) => {
      const next = { ...overrides, ...patch };
      setOverrides(next);
      if (filterTimer.current) window.clearTimeout(filterTimer.current);
      filterTimer.current = window.setTimeout(() => {
        if (!queryRef.current) return;
        void run({ query: queryRef.current, overrides: next, page: 1, mode: "refine" });
      }, 300);
    },
    [overrides, run],
  );

  const goHome = useCallback(() => {
    reset();
    queryRef.current = "";
    setQuery("");
    setOverrides({});
    setSelected(null);
    setSavedOpen(false);
    setRailOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [reset]);

  const openFilters = useCallback(() => {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) {
      const first = document.querySelector<HTMLElement>("#filter-rail input, #filter-rail select");
      first?.focus({ preventScroll: true });
      return;
    }
    setRailOpen(true);
  }, []);

  const closeDrawer = useCallback(() => setSelected(null), []);

  const changeSort = useCallback(
    (value: string) => {
      const next = SORTS.find((option) => option === value) as SortKey | undefined;
      if (next) patchFilters({ sort: next });
    },
    [patchFilters],
  );

  const handleView = useCallback((next: "grid" | "list") => {
    persistView(next);
  }, []);

  const fingerprint = JSON.stringify(overrides);
  const isSaved = saved.some((item) => item.query === query && JSON.stringify(item.overrides) === fingerprint);

  const saveCurrent = useCallback(() => {
    if (!data || !visiblePlan || isSaved) return;
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `saved-${Date.now()}`;
    const entry: SavedSearch = {
      id,
      name: query,
      query,
      overrides,
      plan: visiblePlan,
      savedAt: Date.now(),
    };
    saveSearch(entry);
    showToast("Saved in this browser");
  }, [data, visiblePlan, isSaved, query, overrides, showToast]);

  const exportCsv = useCallback(() => {
    if (!data || data.listings.length === 0) return;
    downloadCsv(data.listings, query);
    showToast(`Exported ${data.listings.length} rows to CSV`);
  }, [data, query, showToast]);

  const loadMore = useCallback(() => {
    if (!data) return;
    void run({ query: queryRef.current, overrides, page: data.page + 1, mode: "page" });
  }, [data, overrides, run]);

  return (
    <div className="min-h-screen pb-16">
      <a
        href="#results"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-ink focus:px-3 focus:py-2 focus:text-sm focus:text-paper"
      >
        Skip to results
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        <div className="shell flex h-14 items-center justify-between gap-3">
          <button type="button" onClick={goHome} className="wordmark flex items-center gap-2" aria-label="SCOUR home">
            <span className="inline-block h-2.5 w-2.5 bg-accent" aria-hidden />
            SCOUR
          </button>
          <div className="flex items-center gap-2">
            <span className="label hidden md:inline">eBay + web scourer</span>
            <button
              type="button"
              className="btn"
              onClick={() => setSavedOpen((open) => !open)}
              aria-expanded={savedOpen}
              aria-controls="saved-panel"
            >
              <BookmarkIcon width={14} height={14} />
              Saved
              {saved.length > 0 ? (
                <span className="rounded bg-sunk px-1 font-mono text-[10px] leading-4">{saved.length}</span>
              ) : null}
            </button>
          </div>
        </div>
      </header>

      {health ? <ConfigBanner ebay={health.ebay} web={health.web} /> : null}

      {savedOpen ? (
        <SavedPanel
          saved={saved}
          recent={recent}
          onRunSaved={(entry) => startSearch(entry.query, entry.overrides)}
          onDeleteSaved={deleteSaved}
          onRunRecent={(item) => startSearch(item)}
          onDismissRecent={(item) => removeRecent(item)}
          onClose={() => setSavedOpen(false)}
        />
      ) : null}

      {!hasSearched ? (
        <Hero
          busy={busy}
          recent={recent}
          onSubmit={(next) => startSearch(next)}
          onDismissRecent={(item) => removeRecent(item)}
        />
      ) : (
        <>
          <div className="toolbar-sticky">
            <div className="shell flex flex-wrap items-center gap-2 py-2">
              <div className="order-1 min-w-0 flex-1 basis-full sm:basis-0">
                <SearchForm key={query} variant="bar" activeQuery={query} busy={busy} onSubmit={(next) => startSearch(next)} />
              </div>
              <div className="order-2 flex flex-1 items-center gap-2 sm:flex-none">
                <label htmlFor={sortId} className="label hidden shrink-0 sm:block">
                  Sort
                </label>
                <select
                  id={sortId}
                  className="field h-9 min-h-0 w-auto flex-1 py-1 text-[12px] sm:flex-none"
                  value={visiblePlan?.sort ?? "deal-score"}
                  onChange={(event) => changeSort(event.target.value)}
                  disabled={!visiblePlan}
                >
                  {SORTS.map((option) => (
                    <option key={option} value={option}>
                      {SORT_LABELS[option]}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn shrink-0 lg:hidden" onClick={openFilters}>
                  <FilterIcon width={14} height={14} />
                  Filters{activeCount > 0 ? ` · ${activeCount}` : ""}
                </button>
              </div>
            </div>
          </div>

          <main id="results" className="shell pb-10 pt-4" aria-busy={busy}>
            {status === "loading" ? <SkeletonResults /> : null}

            {error && !data ? (
              <>
                {failedPlan ? (
                  <PlanChips plan={failedPlan} onPatch={patchFilters} onOpenFilters={openFilters} />
                ) : null}
                <ErrorPanel error={error} onRetry={retry} busy={busy} />
              </>
            ) : null}

            {data ? (
              <div className="grid gap-6 lg:grid-cols-[248px_minmax(0,1fr)]">
                <aside id="filter-rail" className="hidden lg:block">
                  <div className="sticky top-[72px]">
                    {visiblePlan ? (
                      <FilterRail
                        plan={visiblePlan}
                        activeCount={activeCount}
                        onPatch={patchFilters}
                        onClear={() => patchFilters(CLEAR_ALL_FILTERS)}
                      />
                    ) : null}
                  </div>
                </aside>

                <section aria-label="Results">
                  {visiblePlan ? <PlanChips plan={visiblePlan} onPatch={patchFilters} onOpenFilters={openFilters} /> : null}
                  <ResultsBanner data={data} />
                  {error ? <InlineError message={error.message} onRetry={retry} busy={busy} /> : null}

                  <ResultsToolbar
                    data={data}
                    view={view}
                    activeCount={activeCount}
                    saved={isSaved}
                    busy={busy}
                    onView={handleView}
                    onSave={saveCurrent}
                    onExport={exportCsv}
                    onOpenFilters={openFilters}
                  />

                  {data.listings.length === 0 && visiblePlan ? (
                    <EmptyPanel plan={visiblePlan} onPatch={patchFilters} />
                  ) : (
                    <div className={view === "grid" ? "results-grid mt-3" : "results-list mt-3"}>
                      {data.listings.map((listing) => (
                        <ResultCard
                          key={listing.id}
                          listing={listing}
                          median={data.median}
                          view={view}
                          onOpen={setSelected}
                        />
                      ))}
                    </div>
                  )}

                  {data.hasMore ? (
                    <div className="mt-6 flex flex-col items-center gap-2">
                      <button type="button" className="btn btn-primary" onClick={loadMore} disabled={busy}>
                        {busy ? "Loading more…" : `Load ${data.pageSize} more eBay listings`}
                      </button>
                      <p className="text-[11px] text-faint">Web results are only fetched for the first page.</p>
                    </div>
                  ) : null}
                </section>
              </div>
            ) : null}
          </main>
        </>
      )}

      {railOpen && visiblePlan ? (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/40"
            aria-label="Close filters"
            tabIndex={-1}
            onClick={() => setRailOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filters"
            className="absolute inset-y-0 left-0 w-[min(360px,92vw)] overflow-y-auto bg-paper p-3"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="label">Filters</span>
              <button type="button" className="btn btn-quiet h-8 w-8 p-0" onClick={() => setRailOpen(false)} aria-label="Close filters">
                <CloseIcon width={18} height={18} />
              </button>
            </div>
            <FilterRail
              plan={visiblePlan}
              activeCount={activeCount}
              onPatch={patchFilters}
              onClear={() => patchFilters(CLEAR_ALL_FILTERS)}
            />
            <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => setRailOpen(false)}>
              Show {data?.counts.total ?? 0} results
            </button>
          </div>
        </div>
      ) : null}

      {selected ? (
        <DetailDrawer
          listing={selected}
          median={data?.median ?? null}
          comparableCount={data?.comparableCount ?? 0}
          onClose={closeDrawer}
        />
      ) : null}

      <StatusBar data={data} />

      {toast ? (
        <div
          role="status"
          className="fixed bottom-14 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[12px] text-paper shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
