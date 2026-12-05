/** Filter helpers shared by the rail, chips and empty state. */
import type { FilterOverrides, SearchPlan } from "./types";
import { CONDITION_LABELS, formatMoney } from "./format";

export function activeFilterCount(plan: SearchPlan): number {
  let count = 0;
  if (plan.priceMin !== undefined || plan.priceMax !== undefined) count += 1;
  if (plan.conditions.length > 0) count += 1;
  if (plan.buyingFormat !== "any") count += 1;
  if (plan.freeShippingOnly) count += 1;
  if (plan.localPickupOnly) count += 1;
  if (plan.location) count += 1;
  if (plan.excludeTerms.length > 0) count += 1;
  return count;
}

export const CLEAR_ALL_FILTERS: FilterOverrides = {
  priceMin: null,
  priceMax: null,
  conditions: [],
  buyingFormat: "any",
  freeShippingOnly: false,
  localPickupOnly: false,
  pickupZip: null,
  location: null,
  excludeTerms: [],
};

export interface FilterSuggestion {
  label: string;
  patch: FilterOverrides;
}

/** Two concrete, actionable ways to widen an empty result set. */
export function emptySuggestions(plan: SearchPlan): FilterSuggestion[] {
  const suggestions: FilterSuggestion[] = [];

  if (plan.conditions.length > 0) {
    suggestions.push({
      label: `Search all conditions instead of ${plan.conditions.map((condition) => CONDITION_LABELS[condition].toLowerCase()).join(" + ")}`,
      patch: { conditions: [] },
    });
  }
  if (plan.priceMax !== undefined) {
    const raised = Math.ceil((plan.priceMax * 1.5) / 5) * 5;
    suggestions.push({
      label: `Raise the ceiling to ${formatMoney(raised, plan.currency)}`,
      patch: { priceMax: raised },
    });
  }
  if (plan.excludeTerms.length > 0) {
    suggestions.push({
      label: `Drop the exclusion of “${plan.excludeTerms[0]}”`,
      patch: { excludeTerms: [] },
    });
  }
  if (plan.location) {
    suggestions.push({ label: "Sellers worldwide instead of one country", patch: { location: null } });
  }
  if (plan.freeShippingOnly) {
    suggestions.push({ label: "Include listings with paid shipping", patch: { freeShippingOnly: false } });
  }
  if (plan.localPickupOnly) {
    suggestions.push({ label: "Include shipped listings too", patch: { localPickupOnly: false, pickupZip: null } });
  }
  if (plan.buyingFormat !== "any") {
    suggestions.push({ label: "Search auctions and Buy It Now together", patch: { buyingFormat: "any" } });
  }

  const fallbacks: FilterSuggestion[] = [
    { label: "Clear all filters and search broadly", patch: CLEAR_ALL_FILTERS },
    { label: "Sort by best match instead of deal score", patch: { sort: "best-match" } },
  ];

  return [...suggestions, ...fallbacks].slice(0, 2);
}
