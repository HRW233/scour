"use client";

import type { FilterOverrides, SearchPlan } from "@/lib/types";
import { CONDITION_LABELS, FORMAT_LABELS, SORT_LABELS } from "@/lib/format";
import { CloseIcon, FilterIcon } from "./Icons";

interface PlanChipsProps {
  plan: SearchPlan;
  onPatch: (patch: FilterOverrides) => void;
  onOpenFilters?: () => void;
}

function priceLabel(plan: SearchPlan): string | null {
  if (plan.priceMin !== undefined && plan.priceMax !== undefined) {
    return `${plan.priceMin}–${plan.priceMax} ${plan.currency}`;
  }
  if (plan.priceMax !== undefined) return `under ${plan.priceMax} ${plan.currency}`;
  if (plan.priceMin !== undefined) return `over ${plan.priceMin} ${plan.currency}`;
  return null;
}

export function PlanChips({ plan, onPatch, onOpenFilters }: PlanChipsProps) {
  const price = priceLabel(plan);

  return (
    <div className="border-b border-line py-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="label mr-1">Parsed as</span>

        {price ? (
          <span className="chip">
            {price}
            <button
              type="button"
              aria-label={`Remove price filter: ${price}`}
              className="chip-remove"
              onClick={() => onPatch({ priceMin: null, priceMax: null })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ) : null}

        {plan.conditions.map((condition) => (
          <span key={condition} className="chip">
            {CONDITION_LABELS[condition]}
            <button
              type="button"
              aria-label={`Remove condition filter: ${CONDITION_LABELS[condition]}`}
              className="chip-remove"
              onClick={() => onPatch({ conditions: plan.conditions.filter((item) => item !== condition) })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ))}

        {plan.conditions.length === 0 ? (
          <button
            type="button"
            className="chip border-dashed text-muted hover:border-ink hover:text-ink"
            onClick={onOpenFilters}
          >
            + condition
          </button>
        ) : null}

        {plan.buyingFormat !== "any" ? (
          <span className="chip">
            {FORMAT_LABELS[plan.buyingFormat]}
            <button
              type="button"
              aria-label="Remove buying format filter"
              className="chip-remove"
              onClick={() => onPatch({ buyingFormat: "any" })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ) : null}

        {plan.freeShippingOnly ? (
          <span className="chip">
            Free shipping
            <button
              type="button"
              aria-label="Remove free shipping filter"
              className="chip-remove"
              onClick={() => onPatch({ freeShippingOnly: false })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ) : null}

        {plan.localPickupOnly ? (
          <span className="chip">
            Local pickup{plan.pickupZip ? ` · ${plan.pickupZip}` : " · no ZIP"}
            <button
              type="button"
              aria-label="Remove local pickup filter"
              className="chip-remove"
              onClick={() => onPatch({ localPickupOnly: false, pickupZip: null })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ) : null}

        {plan.location ? (
          <span className="chip">
            Ships from {plan.location}
            <button
              type="button"
              aria-label="Remove location filter"
              className="chip-remove"
              onClick={() => onPatch({ location: null })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ) : null}

        {plan.excludeTerms.map((term) => (
          <span key={term} className="chip">
            not “{term}”
            <button
              type="button"
              aria-label={`Remove exclusion: ${term}`}
              className="chip-remove"
              onClick={() => onPatch({ excludeTerms: plan.excludeTerms.filter((item) => item !== term) })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ))}

        {plan.sort !== "deal-score" ? (
          <span className="chip">
            {SORT_LABELS[plan.sort]}
            <button
              type="button"
              aria-label="Reset sort to deal score"
              className="chip-remove"
              onClick={() => onPatch({ sort: "deal-score" })}
            >
              <CloseIcon width={12} height={12} />
            </button>
          </span>
        ) : null}

        <button type="button" onClick={onOpenFilters} className="chip border-dashed text-muted hover:border-ink hover:text-ink">
          <FilterIcon width={12} height={12} />
          Edit filters
        </button>
      </div>

      {plan.notes.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {plan.notes.map((note) => (
            <li key={note} className="text-[11.5px] leading-snug text-faint">
              {note}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
