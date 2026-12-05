/**
 * Relevance, deal scoring and sorting. Every score is derived only from data
 * that came back from a source; nothing is invented.
 */
import type { DealLabel, Listing, SearchPlan, SortKey } from "./types";
import { clamp, median, quantile, timeUntil, tokenize } from "./text";

function conditionCategory(condition: string | undefined): string | null {
  if (!condition) return null;
  const value = condition.toLowerCase();
  if (value.includes("parts") || value.includes("not working")) return "for-parts";
  if (value.includes("refurb") || value.includes("renewed")) return "refurbished";
  if (value.includes("new")) return "new";
  if (value.includes("used") || value.includes("pre-owned") || value.includes("preowned")) return "used";
  return null;
}

function rarityWeights(titles: string[][]): Map<string, number> {
  const documentFrequency = new Map<string, number>();
  for (const tokens of titles) {
    for (const token of new Set(tokens)) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }
  const weights = new Map<string, number>();
  const total = Math.max(titles.length, 1);
  for (const [token, frequency] of documentFrequency) {
    weights.set(token, 1 + Math.log(total / Math.max(frequency, 1)));
  }
  return weights;
}

function spamPenalty(title: string): number {
  const tokens = tokenize(title);
  if (tokens.length === 0) return 0;
  const unique = new Set(tokens);
  const repetition = 1 - unique.size / tokens.length;
  const pipeCount = (title.match(/\|/g) ?? []).length;
  const capsWords = (title.match(/\b[A-Z]{4,}\b/g) ?? []).length;
  let penalty = 0;
  if (repetition > 0.35) penalty += 8;
  if (pipeCount >= 4) penalty += 6;
  if (capsWords >= 4) penalty += 5;
  if (title.length > 140) penalty += 4;
  return Math.min(penalty, 18);
}

function relevance(listing: Listing, plan: SearchPlan, weights: Map<string, number>): number {
  const keywordTokens = tokenize(plan.keywords);
  const titleTokens = new Set(tokenize(listing.title));
  const snippetTokens = new Set(tokenize(listing.snippet ?? ""));

  let matchedWeight = 0;
  let totalWeight = 0;
  for (const token of keywordTokens) {
    const weight = weights.get(token) ?? 1;
    totalWeight += weight;
    if (titleTokens.has(token)) matchedWeight += weight;
    else if (snippetTokens.has(token)) matchedWeight += weight * 0.35;
  }
  const coverage = totalWeight > 0 ? matchedWeight / totalWeight : 0;
  let score = coverage * 55;

  const phrase = plan.keywords.toLowerCase().trim();
  if (phrase.length > 3 && listing.title.toLowerCase().includes(phrase)) score += 12;

  if (plan.conditions.length > 0) {
    const category = conditionCategory(listing.condition);
    if (category && plan.conditions.includes(category as never)) score += 8;
    else if (category) score -= 10;
  }

  if (plan.buyingFormat !== "any" && listing.buyingFormat === plan.buyingFormat) score += 6;

  const priceBasis = listing.totalPrice ?? listing.price;
  if (priceBasis !== null) {
    const inRange =
      (plan.priceMin === undefined || priceBasis >= plan.priceMin) &&
      (plan.priceMax === undefined || priceBasis <= plan.priceMax);
    if (inRange && (plan.priceMin !== undefined || plan.priceMax !== undefined)) score += 6;
  }

  if (listing.shippingCost === 0) score += 4;
  if (listing.imageUrl) score += 6;
  if (listing.sellerFeedbackPercent !== undefined) {
    if (listing.sellerFeedbackPercent >= 99.5) score += 5;
    else if (listing.sellerFeedbackPercent >= 98) score += 3;
  }
  if (listing.source === "web") score -= 3;

  return Math.round(clamp(score - spamPenalty(listing.title), 0, 100));
}

interface DealResult {
  median: number | null;
  comparableCount: number;
  byId: Map<string, { dealScore: number | null; label: DealLabel | null; deltaPct: number | null }>;
}

/** IQR outlier removal, then a median of the remaining total prices. */
function dealScores(listings: Listing[]): DealResult {
  const comparable = listings.filter(
    (listing) => listing.totalPrice !== null && (listing.source === "ebay" || listing.shippingCost !== null),
  );
  const values = comparable
    .map((listing) => listing.totalPrice as number)
    .sort((a, b) => a - b);

  if (values.length < 4) {
    return { median: null, comparableCount: values.length, byId: new Map() };
  }

  const q1 = quantile(values, 0.25);
  const q3 = quantile(values, 0.75);
  const iqr = q3 - q1;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const filtered = values.filter((value) => value >= lower && value <= upper);
  const centre = median(filtered);

  if (centre === null || centre <= 0 || filtered.length < 4) {
    return { median: null, comparableCount: values.length, byId: new Map() };
  }

  const byId = new Map<string, { dealScore: number | null; label: DealLabel | null; deltaPct: number | null }>();
  for (const listing of listings) {
    if (listing.totalPrice === null) {
      byId.set(listing.id, { dealScore: null, label: null, deltaPct: null });
      continue;
    }
    const ratio = listing.totalPrice / centre;
    const deltaPct = Math.round((ratio - 1) * 100);
    const label: DealLabel = ratio <= 0.8 ? "great" : ratio <= 1.05 ? "fair" : "above";
    byId.set(listing.id, {
      dealScore: Math.round(clamp(50 + (1 - ratio) * 100, 0, 100)),
      label,
      deltaPct,
    });
  }

  return { median: Math.round(centre * 100) / 100, comparableCount: filtered.length, byId };
}

function whyChips(listing: Listing, plan: SearchPlan, medianPrice: number | null): string[] {
  const chips: string[] = [];
  const title = listing.title.toLowerCase();

  if (listing.dealLabel && listing.dealDeltaPct !== null) {
    chips.push(
      listing.dealDeltaPct < 0
        ? `${Math.abs(listing.dealDeltaPct)}% below median`
        : `${listing.dealDeltaPct}% above median`,
    );
  }

  const keyword = tokenize(plan.keywords).find((token) => title.includes(token) && token.length > 2);
  if (keyword) chips.push(`matches “${keyword}”`);

  if (listing.endsAt) {
    const remaining = timeUntil(listing.endsAt);
    if (remaining && remaining !== "ended") {
      const hours = Number(remaining.split("h")[0]?.split("d")[0] ?? NaN);
      if (remaining.includes("m") || (Number.isFinite(hours) && hours < 48)) {
        chips.push(`ends in ${remaining}`);
      }
    }
  }

  if (plan.freeShippingOnly && listing.shippingCost === 0) chips.push("free shipping");
  if (listing.sellerFeedbackPercent !== undefined && listing.sellerFeedbackPercent >= 99) {
    chips.push(`${listing.sellerFeedbackPercent.toFixed(1)}% seller`);
  }
  if (listing.condition && listing.condition.toLowerCase().includes("new")) chips.push("new condition");

  if (medianPrice !== null && listing.totalPrice !== null && chips.length === 0) {
    chips.push("around the median price");
  }

  return chips.slice(0, 3);
}

export interface RankingResult {
  listings: Listing[];
  median: number | null;
  comparableCount: number;
}

export function rankListings(input: Listing[], plan: SearchPlan): RankingResult {
  const listings = input.map((listing) => ({ ...listing }));
  const weights = rarityWeights(listings.map((listing) => tokenize(listing.title)));

  for (const listing of listings) {
    listing.relevanceScore = relevance(listing, plan, weights);
  }

  const deal = dealScores(listings);
  for (const listing of listings) {
    const result = deal.byId.get(listing.id);
    listing.dealScore = result?.dealScore ?? null;
    listing.dealLabel = result?.label ?? null;
    listing.dealDeltaPct = result?.deltaPct ?? null;
    listing.why = whyChips(listing, plan, deal.median);
  }

  return {
    listings: sortListings(listings, plan.sort),
    median: deal.median,
    comparableCount: deal.comparableCount,
  };
}

function priceBasis(listing: Listing): number {
  return listing.totalPrice ?? listing.price ?? Number.POSITIVE_INFINITY;
}

export function sortListings(listings: Listing[], sort: SortKey): Listing[] {
  const sorted = [...listings];
  switch (sort) {
    case "best-match":
      return sorted.sort((a, b) => b.relevanceScore - a.relevanceScore);
    case "price-asc":
      return sorted.sort((a, b) => priceBasis(a) - priceBasis(b));
    case "price-desc":
      return sorted.sort((a, b) => {
        const left = a.totalPrice ?? a.price ?? Number.NEGATIVE_INFINITY;
        const right = b.totalPrice ?? b.price ?? Number.NEGATIVE_INFINITY;
        return right - left;
      });
    case "ending-soon":
      return sorted.sort((a, b) => {
        const left = a.endsAt ? Date.parse(a.endsAt) : Number.POSITIVE_INFINITY;
        const right = b.endsAt ? Date.parse(b.endsAt) : Number.POSITIVE_INFINITY;
        return left - right;
      });
    case "deal-score":
      return sorted.sort((a, b) => {
        const left = a.dealScore ?? -1;
        const right = b.dealScore ?? -1;
        if (right !== left) return right - left;
        if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
        return priceBasis(a) - priceBasis(b);
      });
  }
}
