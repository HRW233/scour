/**
 * eBay Browse API client. Server-side only.
 *
 * - OAuth 2.0 client-credentials token cached in memory until 2 minutes before
 *   expiry. One token request at a time, even under concurrent searches.
 * - Every filter maps to a real Browse API `filter` value; anything eBay cannot
 *   express is reported in `plan.notes` by the parser instead of being faked.
 */
import { getEnv, marketplaceCountry, type ServerEnv } from "./env";
import { SourceError, classifyFetchError } from "./errors";
import type { Condition, RawEbayItem, SearchPlan } from "./types";
import { toNumber } from "./text";

const TOKEN_SAFETY_MS = 120_000;
const TOKEN_TIMEOUT_MS = 4_000;
const SEARCH_TIMEOUT_MS = 6_000;
const MAX_LIMIT = 50;

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
}

interface EbaySearchResponse {
  total?: number;
  itemSummaries?: RawEbayItem[];
  warnings?: Array<{ message?: string }>;
}

let cachedToken: CachedToken | null = null;
let inflightToken: Promise<CachedToken> | null = null;

function apiHost(env: ServerEnv): string {
  return env.ebayEnv === "sandbox" ? "https://api.sandbox.ebay.com" : "https://api.ebay.com";
}

function base64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function requestToken(env: ServerEnv): Promise<CachedToken> {
  const credentials = base64(`${env.ebayClientId}:${env.ebayClientSecret}`);
  let response: Response;
  try {
    response = await fetch(`${apiHost(env)}/identity/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
      cache: "no-store",
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
  } catch (error) {
    throw classifyFetchError(error, "eBay sign-in");
  }

  if (!response.ok) {
    // Never surface response bodies: they can echo request metadata.
    if (response.status === 401 || response.status === 403) {
      throw new SourceError("auth", "eBay rejected the API credentials. Check EBAY_CLIENT_ID and EBAY_CLIENT_SECRET.");
    }
    if (response.status === 429) {
      throw new SourceError("rate-limit", "eBay is throttling requests right now.");
    }
    throw new SourceError("upstream", `eBay sign-in failed (HTTP ${response.status}).`);
  }

  const payload = (await response.json()) as TokenResponse;
  if (!payload.access_token) {
    throw new SourceError("upstream", "eBay sign-in returned no access token.");
  }
  const lifetimeSeconds = typeof payload.expires_in === "number" && payload.expires_in > 0 ? payload.expires_in : 7200;
  return {
    accessToken: payload.access_token,
    expiresAt: Date.now() + lifetimeSeconds * 1000,
  };
}

async function getAccessToken(env: ServerEnv): Promise<string> {
  if (cachedToken && cachedToken.expiresAt - TOKEN_SAFETY_MS > Date.now()) {
    return cachedToken.accessToken;
  }
  if (!inflightToken) {
    inflightToken = requestToken(env)
      .then((token) => {
        cachedToken = token;
        return token;
      })
      .finally(() => {
        inflightToken = null;
      });
  }
  const token = await inflightToken;
  return token.accessToken;
}

const CONDITION_IDS: Record<Condition, string> = {
  new: "1000|1500",
  used: "3000|4000|5000|6000",
  refurbished: "2000|2500",
  "for-parts": "7000",
};

function buildFilter(plan: SearchPlan, environment: ServerEnv): string {
  const filters: string[] = [];

  if (plan.priceMin !== undefined || plan.priceMax !== undefined) {
    const low = plan.priceMin !== undefined ? plan.priceMin.toFixed(2) : "";
    const high = plan.priceMax !== undefined ? plan.priceMax.toFixed(2) : "";
    filters.push(`price:[${low}..${high}]`);
    filters.push(`priceCurrency:${plan.currency}`);
  }

  if (plan.conditions.length > 0) {
    const ids = plan.conditions.map((condition) => CONDITION_IDS[condition]).join("|");
    filters.push(`conditions:{${ids}}`);
  }

  // eBay only returns Buy It Now listings unless auctions are asked for.
  if (plan.buyingFormat === "auction") {
    filters.push("buyingOptions:{AUCTION}");
  } else if (plan.buyingFormat === "buy-now") {
    filters.push("buyingOptions:{FIXED_PRICE}");
  } else {
    filters.push("buyingOptions:{FIXED_PRICE|AUCTION}");
  }

  if (plan.location) {
    filters.push(`itemLocationCountry:${plan.location}`);
  }

  const deliveryCountry = plan.location ?? marketplaceCountry(environment.ebayMarketplaceId);
  if (plan.freeShippingOnly) {
    filters.push("maxDeliveryCost:0");
    filters.push(`deliveryCountry:${deliveryCountry}`);
  }

  // eBay requires all four pickup filters together, so only apply when we have
  // a real postal code. Otherwise the parser adds a visible note.
  if (plan.localPickupOnly && plan.pickupZip) {
    filters.push(`pickupCountry:${deliveryCountry}`);
    filters.push(`pickupPostalCode:${plan.pickupZip}`);
    filters.push("pickupRadius:25");
    filters.push("pickupRadiusUnit:mi");
    filters.push("deliveryOptions:{SELLER_ARRANGED_LOCAL_PICKUP}");
  }

  return filters.join(",");
}

function buildSort(sort: SearchPlan["sort"]): string | null {
  switch (sort) {
    case "price-asc":
      return "price";
    case "price-desc":
      return "-price";
    case "ending-soon":
      return "endingSoonest";
    case "best-match":
    case "deal-score":
      // Best Match; deal-score re-ranks locally using the comparable median.
      return null;
  }
}

export interface EbaySearchResult {
  items: RawEbayItem[];
  total: number;
}

export async function searchEbay(
  plan: SearchPlan,
  options: { limit?: number; offset?: number } = {},
): Promise<EbaySearchResult> {
  const environment = getEnv();
  if (!environment.ebayClientId || !environment.ebayClientSecret) {
    throw new SourceError("not-configured", "eBay API keys are not configured.");
  }

  const limit = Math.min(Math.max(options.limit ?? MAX_LIMIT, 1), MAX_LIMIT);
  const offset = Math.max(options.offset ?? 0, 0);
  const token = await getAccessToken(environment);

  const params = new URLSearchParams({
    q: plan.keywords.slice(0, 100),
    limit: String(limit),
    offset: String(offset),
  });

  const filter = buildFilter(plan, environment);
  if (filter) params.set("filter", filter);
  const sort = buildSort(plan.sort);
  if (sort) params.set("sort", sort);

  let response: Response;
  try {
    response = await fetch(`${apiHost(environment)}/buy/browse/v1/item_summary/search?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-EBAY-C-MARKETPLACE-ID": environment.ebayMarketplaceId,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
  } catch (error) {
    throw classifyFetchError(error, "eBay");
  }

  if (!response.ok) {
    if (response.status === 401) {
      cachedToken = null;
      throw new SourceError("auth", "eBay rejected the access token. It will be refreshed on the next search.");
    }
    if (response.status === 429) {
      throw new SourceError("rate-limit", "eBay's search quota is exhausted for the moment.");
    }
    if (response.status === 400) {
      throw new SourceError("upstream", "eBay could not understand one of the filters. Try removing a filter.");
    }
    throw new SourceError("upstream", `eBay returned HTTP ${response.status}.`);
  }

  let payload: EbaySearchResponse;
  try {
    payload = (await response.json()) as EbaySearchResponse;
  } catch (error) {
    throw classifyFetchError(error, "eBay");
  }

  const items = Array.isArray(payload.itemSummaries) ? payload.itemSummaries : [];
  const total = typeof payload.total === "number" ? payload.total : items.length;
  return { items: items.filter(isUsableItem), total };
}

function isUsableItem(item: RawEbayItem): boolean {
  return Boolean(item && typeof item.itemId === "string" && typeof item.title === "string" && item.title.trim());
}

export function ebayItemPrice(item: RawEbayItem): number | null {
  const isAuction = item.buyingOptions?.includes("AUCTION") ?? false;
  if (isAuction && item.currentBidPrice) {
    return toNumber(item.currentBidPrice.value);
  }
  return toNumber(item.price?.value);
}
