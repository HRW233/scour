/**
 * Web search adapter. Brave Search API is the default provider; swapping in
 * another provider means implementing `WebSearchProvider` and changing
 * `activeProvider()`.
 */
import { getEnv, marketplaceCountry } from "./env";
import { SourceError, classifyFetchError } from "./errors";
import type { RawWebResult, SearchPlan } from "./types";
import { toNumber, truncate } from "./text";

const WEB_TIMEOUT_MS = 6_000;
const MAX_RESULTS = 20;

const BLOCKED_DOMAINS = ["ebay.com", "ebay.co.uk", "ebay.de", "ebay.ca", "ebay.com.au"];

export interface WebSearchProvider {
  name: string;
  search(query: string, options: { count: number; country: string }): Promise<RawWebResult[]>;
}

interface BraveThumbnail {
  src?: string;
}

interface BraveWebResult {
  title?: string;
  url?: string;
  description?: string;
  thumbnail?: BraveThumbnail;
}

interface BraveResponse {
  web?: { results?: BraveWebResult[] };
}

function priceFromText(text: string): { price: number | null; currency?: string } {
  // Only a currency-prefixed amount counts; we never guess a price.
  const match = text.match(/(US\$|CA\$|A\$|NZ\$|\$|£|€|¥)\s?(\d[\d,]*(?:\.\d{1,2})?)/);
  if (!match) return { price: null };
  const symbol = match[1] ?? "$";
  const value = toNumber(match[2] ?? null);
  if (value === null) return { price: null };
  const currency =
    symbol === "£" ? "GBP" : symbol === "€" ? "EUR" : symbol === "¥" ? "JPY" : symbol === "A$" ? "AUD" : symbol === "CA$" ? "CAD" : "USD";
  return { price: value, currency };
}

class BraveSearchProvider implements WebSearchProvider {
  readonly name = "brave";

  async search(query: string, options: { count: number; country: string }): Promise<RawWebResult[]> {
    const env = getEnv();
    if (!env.webSearchApiKey) throw new SourceError("not-configured", "Web search is not configured.");

    const params = new URLSearchParams({
      q: query.slice(0, 380),
      count: String(Math.min(Math.max(options.count, 1), MAX_RESULTS)),
      country: options.country.toLowerCase(),
      safesearch: "moderate",
      text_decorations: "false",
    });

    let response: Response;
    try {
      response = await fetch(`https://api.search.brave.com/res/v1/web/search?${params.toString()}`, {
        headers: {
          Accept: "application/json",
          "X-Subscription-Token": env.webSearchApiKey,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(WEB_TIMEOUT_MS),
      });
    } catch (error) {
      throw classifyFetchError(error, "Web search");
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new SourceError("auth", "The web search key was rejected. Check WEB_SEARCH_API_KEY.");
      }
      if (response.status === 429) {
        throw new SourceError("rate-limit", "The web search quota is exhausted for the moment.");
      }
      throw new SourceError("upstream", `Web search returned HTTP ${response.status}.`);
    }

    let payload: BraveResponse;
    try {
      payload = (await response.json()) as BraveResponse;
    } catch (error) {
      throw classifyFetchError(error, "Web search");
    }

    const results = Array.isArray(payload.web?.results) ? payload.web.results : [];
    const mapped: RawWebResult[] = [];

    for (const result of results) {
      if (!result.url || !result.title) continue;
      if (!/^https?:\/\//i.test(result.url)) continue;
      if (isBlockedDomain(result.url)) continue;

      const description = typeof result.description === "string" ? stripHtml(result.description) : "";
      const parsed = priceFromText(`${result.title} ${description}`);
      const thumbnail = result.thumbnail?.src;

      mapped.push({
        title: truncate(stripHtml(result.title), 160),
        url: result.url,
        description: truncate(description, 400),
        thumbnailUrl: typeof thumbnail === "string" && /^https?:\/\//i.test(thumbnail) ? thumbnail : undefined,
        price: parsed.price,
        currency: parsed.currency,
      });
    }

    return mapped;
  }
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function isBlockedDomain(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return BLOCKED_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return true;
  }
}

export function activeProvider(): WebSearchProvider {
  return new BraveSearchProvider();
}

/** Turn the plan into the actual web query. */
export function buildWebQuery(plan: SearchPlan): string {
  const exclusions = plan.excludeTerms.map((term) => `-${term}`).join(" ");
  const parts = [plan.keywords, exclusions, plan.priceMax ? `under ${plan.priceMax} ${plan.currency}` : "", "price"]
    .filter(Boolean)
    .join(" ")
    .trim();
  return parts || plan.webAngle;
}

export function webCountry(plan: SearchPlan): string {
  return plan.location ?? marketplaceCountry(getEnv().ebayMarketplaceId);
}

export async function searchWeb(plan: SearchPlan): Promise<RawWebResult[]> {
  if (!getEnv().webSearchApiKey) {
    throw new SourceError("not-configured", "Web search is not configured.");
  }
  const provider = activeProvider();
  return provider.search(buildWebQuery(plan), { count: MAX_RESULTS, country: webCountry(plan) });
}
