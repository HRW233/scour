/** Map every source into the single Listing record and merge duplicates. */
import { ebayItemPrice } from "./ebayClient";
import type { AlsoSeen, Listing, RawEbayItem, RawWebResult, SearchPlan } from "./types";
import { domainOf, jaccard, titleKey, toNumber, tokenize, truncate } from "./text";

function hash(input: string): string {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(36);
}

function cleanShipping(item: RawEbayItem): number | null {
  const options = item.shippingOptions;
  if (!Array.isArray(options) || options.length === 0) return null;

  const costs: number[] = [];
  let freeOption = false;
  for (const option of options) {
    if (option.shippingCostType === "FREE") {
      freeOption = true;
      continue;
    }
    const value = toNumber(option.shippingCost?.value);
    if (value !== null) costs.push(value);
  }
  if (costs.length > 0) return Math.min(...costs);
  return freeOption ? 0 : null;
}

function formatLocation(item: RawEbayItem): string | undefined {
  const location = item.itemLocation;
  if (!location) return undefined;
  const parts = [location.city, location.stateOrProvince].filter(
    (part): part is string => typeof part === "string" && part.trim().length > 0,
  );
  if (parts.length > 0) return parts.join(", ");
  if (location.country) return location.country;
  return undefined;
}

export function normalizeEbayItem(item: RawEbayItem, plan: SearchPlan, fetchedAt: number): Listing | null {
  const url = item.itemWebUrl || item.itemAffiliateWebUrl;
  if (!url) return null;

  const price = ebayItemPrice(item);
  const shippingCost = cleanShipping(item);
  const totalPrice = price !== null && shippingCost !== null ? round(price + shippingCost) : null;
  const currency = item.price?.currency ?? item.currentBidPrice?.currency ?? plan.currency;
  const isAuction = item.buyingOptions?.includes("AUCTION") ?? false;
  const images = [item.image?.imageUrl, ...(item.additionalImages ?? []).map((image) => image.imageUrl)]
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .filter((value, index, all) => all.indexOf(value) === index)
    .slice(0, 6);

  return {
    id: `ebay:${item.itemId}`,
    source: "ebay",
    title: item.title.trim(),
    url,
    imageUrl: images[0],
    images,
    price,
    shippingCost,
    totalPrice,
    currency,
    condition: item.condition,
    buyingFormat: isAuction ? "auction" : "buy-now",
    sellerName: item.seller?.username,
    sellerFeedback: item.seller?.feedbackScore,
    sellerFeedbackPercent: toNumber(item.seller?.feedbackPercentage) ?? undefined,
    location: formatLocation(item),
    endsAt: item.itemEndDate,
    bidCount: typeof item.bidCount === "number" ? item.bidCount : undefined,
    snippet: undefined,
    fetchedAt,
    relevanceScore: 0,
    dealScore: null,
    dealLabel: null,
    dealDeltaPct: null,
    why: [],
    alsoSeen: [],
  };
}

export function normalizeWebResult(result: RawWebResult, plan: SearchPlan, fetchedAt: number): Listing | null {
  if (!result.url) return null;
  const domain = domainOf(result.url);
  if (!domain) return null;

  return {
    id: `web:${domain}:${hash(result.url)}`,
    source: "web",
    title: result.title,
    url: result.url,
    imageUrl: result.thumbnailUrl,
    images: result.thumbnailUrl ? [result.thumbnailUrl] : [],
    price: result.price ?? null,
    shippingCost: null,
    totalPrice: null,
    currency: result.currency ?? plan.currency,
    condition: undefined,
    buyingFormat: undefined,
    sellerName: domain,
    sellerFeedback: undefined,
    sellerFeedbackPercent: undefined,
    location: undefined,
    endsAt: undefined,
    bidCount: undefined,
    snippet: result.description ? truncate(result.description, 320) : undefined,
    fetchedAt,
    relevanceScore: 0,
    dealScore: null,
    dealLabel: null,
    dealDeltaPct: null,
    why: [],
    alsoSeen: [],
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface MergeResult {
  listings: Listing[];
  duplicates: number;
}

function pricesComparable(a: Listing, b: Listing): boolean {
  if (a.price === null || b.price === null) return false;
  if (a.currency !== b.currency) return false;
  const larger = Math.max(a.price, b.price);
  if (larger === 0) return true;
  return Math.abs(a.price - b.price) / larger <= 0.03;
}

/**
 * eBay items are unique by itemId. Web hits that near-match an eBay listing
 * (title tokens + price within 3%) are attached to that card as "also seen".
 * Web-to-web duplicates on the same domain are collapsed as well.
 */
export function mergeListings(ebay: Listing[], web: Listing[]): MergeResult {
  const merged: Listing[] = [];
  const seenEbayIds = new Set<string>();
  const ebayByKey = new Map<string, { listing: Listing; tokens: string[] }>();

  for (const listing of ebay) {
    if (seenEbayIds.has(listing.id)) continue;
    seenEbayIds.add(listing.id);
    merged.push(listing);
    ebayByKey.set(listing.id, { listing, tokens: tokenize(listing.title) });
  }

  const webKeys: Array<{ listing: Listing; tokens: string[] }> = [];
  let duplicates = 0;

  for (const listing of web) {
    const tokens = tokenize(listing.title);
    let attached = false;

    for (const candidate of ebayByKey.values()) {
      if (jaccard(tokens, candidate.tokens) >= 0.62 && pricesComparable(listing, candidate.listing)) {
        candidate.listing.alsoSeen.push(toAlsoSeen(listing));
        attached = true;
        break;
      }
    }
    if (attached) {
      duplicates += 1;
      continue;
    }

    const webDuplicate = webKeys.find(
      (candidate) =>
        jaccard(tokens, candidate.tokens) >= 0.85 &&
        domainOf(candidate.listing.url) === domainOf(listing.url) &&
        (candidate.listing.price === null || listing.price === null || pricesComparable(candidate.listing, listing)),
    );
    if (webDuplicate) {
      webDuplicate.listing.alsoSeen.push(toAlsoSeen(listing));
      duplicates += 1;
      continue;
    }

    webKeys.push({ listing, tokens });
    merged.push(listing);
  }

  return { listings: merged, duplicates };
}

function toAlsoSeen(listing: Listing): AlsoSeen {
  return {
    title: listing.title,
    url: listing.url,
    source: listing.source,
    domain: domainOf(listing.url) || listing.sellerName || "web",
    snippet: listing.snippet,
  };
}

/** Apply the user's excluded terms to titles after fetching (visible in the plan). */
export function applyExclusions(listings: Listing[], excludeTerms: string[]): { listings: Listing[]; removed: number } {
  if (excludeTerms.length === 0) return { listings, removed: 0 };
  const kept = listings.filter((listing) => {
    const title = listing.title.toLowerCase();
    return !excludeTerms.some((term) => term.length > 1 && title.includes(term));
  });
  return { listings: kept, removed: listings.length - kept.length };
}

/** Used by the de-dupe unit check and export filenames. */
export function listingKey(listing: Listing): string {
  return titleKey(listing.title);
}
