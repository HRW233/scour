/** Server-side search orchestration: parse → fetch in parallel → merge → rank. */
import { TtlCache } from "./cache";
import { demoListings } from "./demo";
import { searchEbay } from "./ebayClient";
import { ebayConfigured, getEnv, webConfigured } from "./env";
import { SourceError, classifyFetchError, withDeadline } from "./errors";
import { applyExclusions, mergeListings, normalizeEbayItem, normalizeWebResult } from "./normalize";
import { applyOverrides, parseQuery } from "./queryParse";
import { rankListings } from "./rank";
import type {
  ApiErrorBody,
  FilterOverrides,
  Listing,
  SearchPlan,
  SearchResponse,
  SourceReport,
} from "./types";
import { searchWeb } from "./webClient";

const SOURCE_TIMEOUT_MS = 6_000;
const DEFAULT_PAGE_SIZE = 50;

const cache = new TtlCache<SearchResponse>(60_000, 200);

export interface SearchRequest {
  query: string;
  page?: number;
  limit?: number;
  overrides?: FilterOverrides;
}

export type SearchOutcome =
  | { kind: "ok"; status: 200; body: SearchResponse }
  | { kind: "error"; status: 502; body: ApiErrorBody };

interface SourceOutcome {
  report: SourceReport;
  listings: Listing[];
  total?: number;
}

function emptyReport(
  source: SourceReport["source"],
  configured: boolean,
  reason: SourceReport["reason"],
  message: string,
  durationMs = 0,
): SourceReport {
  return { source, configured, ok: false, count: 0, reason, message, durationMs };
}

async function runEbay(plan: SearchPlan, page: number, pageSize: number): Promise<SourceOutcome> {
  const startedAt = Date.now();
  const env = getEnv();
  if (!ebayConfigured(env)) {
    return {
      report: emptyReport(
        "ebay",
        false,
        "not-configured",
        "eBay is not connected: EBAY_CLIENT_ID and EBAY_CLIENT_SECRET are missing.",
      ),
      listings: [],
    };
  }

  try {
    const result = await withDeadline(
      searchEbay(plan, { limit: pageSize, offset: (page - 1) * pageSize }),
      SOURCE_TIMEOUT_MS,
      () => new SourceError("timeout", "eBay did not answer within 6 seconds."),
    );
    const fetchedAt = Date.now();
    const listings = result.items
      .map((item) => normalizeEbayItem(item, plan, fetchedAt))
      .filter((item): item is Listing => item !== null);

    return {
      report: {
        source: "ebay",
        configured: true,
        ok: true,
        count: listings.length,
        durationMs: Date.now() - startedAt,
      },
      listings,
      total: result.total,
    };
  } catch (error) {
    const sourceError = classifyFetchError(error, "eBay");
    return {
      report: emptyReport("ebay", true, sourceError.reason, sourceError.message, Date.now() - startedAt),
      listings: [],
    };
  }
}

async function runWeb(plan: SearchPlan, page: number): Promise<SourceOutcome> {
  const startedAt = Date.now();
  const env = getEnv();
  if (!webConfigured(env)) {
    return {
      report: emptyReport(
        "web",
        false,
        "not-configured",
        "Web search is off: WEB_SEARCH_API_KEY is not set, so no web results were searched.",
      ),
      listings: [],
    };
  }
  if (page > 1) {
    return {
      report: {
        source: "web",
        configured: true,
        ok: true,
        count: 0,
        durationMs: 0,
        message: "Web results are only fetched for the first page.",
      },
      listings: [],
    };
  }

  try {
    const results = await withDeadline(searchWeb(plan), SOURCE_TIMEOUT_MS, () =>
      new SourceError("timeout", "The web search did not answer within 6 seconds."),
    );
    const fetchedAt = Date.now();
    const listings = results
      .map((result) => normalizeWebResult(result, plan, fetchedAt))
      .filter((item): item is Listing => item !== null);
    return {
      report: {
        source: "web",
        configured: true,
        ok: true,
        count: listings.length,
        durationMs: Date.now() - startedAt,
      },
      listings,
    };
  } catch (error) {
    const sourceError = classifyFetchError(error, "Web search");
    return {
      report: emptyReport("web", true, sourceError.reason, sourceError.message, Date.now() - startedAt),
      listings: [],
    };
  }
}

function countsFor(listings: Listing[]): { ebay: number; web: number; total: number } {
  const ebay = listings.filter((listing) => listing.source === "ebay").length;
  const web = listings.filter((listing) => listing.source === "web").length;
  return { ebay, web, total: listings.length };
}

export async function performSearch(request: SearchRequest): Promise<SearchOutcome> {
  const env = getEnv();
  const page = Math.max(1, Math.min(request.page ?? 1, 20));
  const pageSize = Math.max(1, Math.min(request.limit ?? DEFAULT_PAGE_SIZE, 50));
  const plan = applyOverrides(parseQuery(request.query), request.overrides ?? {});

  if (plan.excludeTerms.length > 0) {
    plan.notes = [
      ...plan.notes.filter((note) => !note.startsWith("Excluded terms")),
      `Excluded terms are removed after fetching: ${plan.excludeTerms.join(", ")}.`,
    ];
  }

  const cacheKey = JSON.stringify({ plan, page, pageSize });
  const hit = cache.get(cacheKey);
  if (hit) {
    return { kind: "ok", status: 200, body: { ...hit, cached: true } };
  }

  const [ebayResult, webResult] = await Promise.all([runEbay(plan, page, pageSize), runWeb(plan, page)]);

  const ebayListings = ebayResult.listings;
  const webListings = webResult.listings;
  const merged = mergeListings(ebayListings, webListings);
  const filtered = applyExclusions(merged.listings, plan.excludeTerms);
  const fetchedAt = Date.now();

  let ranked = rankListings(filtered.listings, plan);
  let demo = false;

  const noSources =
    !ebayResult.report.ok &&
    !webResult.report.ok &&
    ebayListings.length === 0 &&
    webListings.length === 0;

  if (noSources && env.demo) {
    ranked = rankListings(demoListings(plan, fetchedAt), plan);
    demo = true;
  }

  if (noSources && !env.demo) {
    const sources = [ebayResult.report, webResult.report];
    const allUnconfigured = sources.every((report) => report.reason === "not-configured");
    return {
      kind: "error",
      status: 502,
      body: {
        error: {
          code: allUnconfigured ? "no_sources" : "all_sources_failed",
          message: allUnconfigured
            ? "No data sources are configured yet. Add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET (and optionally WEB_SEARCH_API_KEY) to start scouring."
            : "Both eBay and web search failed, so these results would be incomplete. Try again in a moment.",
          retryable: true,
          sources,
        },
        plan,
      },
    };
  }

  const hasMore =
    typeof ebayResult.total === "number" && ebayResult.total > page * pageSize && ebayResult.report.ok;

  const response: SearchResponse = {
    plan,
    listings: ranked.listings,
    counts: countsFor(ranked.listings),
    median: ranked.median,
    comparableCount: ranked.comparableCount,
    sources: [ebayResult.report, webResult.report],
    fetchedAt,
    cached: false,
    demo,
    page,
    pageSize,
    hasMore,
  };

  cache.set(cacheKey, response);
  return { kind: "ok", status: 200, body: response };
}

/** Exposed for the parsing spot-check script. */
export function planFor(query: string, overrides: FilterOverrides = {}): SearchPlan {
  return applyOverrides(parseQuery(query), overrides);
}
