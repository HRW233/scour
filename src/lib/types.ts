/**
 * Shared domain types. Everything the API returns is described here so the
 * client never has to guess a shape.
 */

export const SOURCES = ["ebay", "web"] as const;
export type Source = (typeof SOURCES)[number];

export const CONDITIONS = ["new", "used", "refurbished", "for-parts"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const BUYING_FORMATS = ["any", "buy-now", "auction"] as const;
export type BuyingFormat = (typeof BUYING_FORMATS)[number];

export const SORTS = [
  "best-match",
  "price-asc",
  "price-desc",
  "ending-soon",
  "deal-score",
] as const;
export type SortKey = (typeof SORTS)[number];

export type DealLabel = "great" | "fair" | "above";

export type SourceReason =
  | "not-configured"
  | "timeout"
  | "auth"
  | "rate-limit"
  | "upstream"
  | "network"
  | "disabled";

/** Safe, value-free report of what one upstream source did. */
export interface SourceReport {
  source: Source;
  configured: boolean;
  ok: boolean;
  count: number;
  reason?: SourceReason;
  message?: string;
  durationMs: number;
}

/** The typed interpretation of a free-text request. */
export interface SearchPlan {
  rawQuery: string;
  keywords: string;
  excludeTerms: string[];
  priceMin?: number;
  priceMax?: number;
  currency: string;
  conditions: Condition[];
  buyingFormat: BuyingFormat;
  /** ISO-3166 alpha-2 country inferred from the query, if any. */
  location?: string;
  localPickupOnly: boolean;
  /** ZIP/postcode required by eBay to search local pickup. */
  pickupZip?: string;
  freeShippingOnly: boolean;
  sort: SortKey;
  webAngle: string;
  /** Filters the user asked for that a source cannot express, in plain words. */
  notes: string[];
}

/** Fields the user can change in the UI; everything else comes from the parser. */
export interface FilterOverrides {
  priceMin?: number | null;
  priceMax?: number | null;
  conditions?: Condition[];
  buyingFormat?: BuyingFormat;
  location?: string | null;
  excludeTerms?: string[];
  localPickupOnly?: boolean;
  pickupZip?: string | null;
  freeShippingOnly?: boolean;
  sort?: SortKey;
}

export interface AlsoSeen {
  title: string;
  url: string;
  source: Source;
  domain: string;
  snippet?: string;
}

/** One normalized listing from any source. */
export interface Listing {
  id: string;
  source: Source;
  title: string;
  url: string;
  imageUrl?: string;
  images: string[];
  price: number | null;
  shippingCost: number | null;
  totalPrice: number | null;
  currency: string;
  condition?: string;
  buyingFormat?: "buy-now" | "auction";
  sellerName?: string;
  sellerFeedback?: number;
  sellerFeedbackPercent?: number;
  location?: string;
  endsAt?: string;
  bidCount?: number;
  snippet?: string;
  fetchedAt: number;
  relevanceScore: number;
  dealScore: number | null;
  dealLabel: DealLabel | null;
  dealDeltaPct: number | null;
  why: string[];
  alsoSeen: AlsoSeen[];
  demo?: boolean;
}

export interface SearchCounts {
  ebay: number;
  web: number;
  total: number;
}

export interface SearchResponse {
  plan: SearchPlan;
  listings: Listing[];
  counts: SearchCounts;
  median: number | null;
  comparableCount: number;
  sources: SourceReport[];
  fetchedAt: number;
  cached: boolean;
  demo: boolean;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface ApiErrorBody {
  error: {
    code:
      | "invalid_input"
      | "rate_limited"
      | "no_sources"
      | "all_sources_failed"
      | "internal";
    message: string;
    retryable: boolean;
    sources?: SourceReport[];
  };
  plan?: SearchPlan;
}

/** Everything a source returns before normalization. */
export interface RawEbayItem {
  itemId: string;
  title: string;
  itemWebUrl: string;
  itemAffiliateWebUrl?: string;
  image?: { imageUrl?: string };
  additionalImages?: Array<{ imageUrl?: string }>;
  price?: { value?: string; currency?: string };
  currentBidPrice?: { value?: string; currency?: string };
  shippingOptions?: Array<{
    shippingCost?: { value?: string; currency?: string };
    shippingCostType?: string;
    type?: string;
  }>;
  buyingOptions?: string[];
  condition?: string;
  conditionId?: string;
  seller?: {
    username?: string;
    feedbackScore?: number;
    feedbackPercentage?: string;
  };
  itemLocation?: {
    city?: string;
    stateOrProvince?: string;
    country?: string;
    postalCode?: string;
  };
  itemEndDate?: string;
  bidCount?: number;
}

export interface RawWebResult {
  title: string;
  url: string;
  description?: string;
  thumbnailUrl?: string;
  price?: number | null;
  currency?: string;
}
