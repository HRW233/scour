"use client";

import { useId } from "react";
import type { BuyingFormat, Condition, FilterOverrides, SearchPlan } from "@/lib/types";
import { BUYING_FORMATS, CONDITIONS, SORTS } from "@/lib/types";
import { CONDITION_LABELS, FORMAT_LABELS, SORT_LABELS } from "@/lib/format";

interface FilterRailProps {
  plan: SearchPlan;
  activeCount: number;
  onPatch: (patch: FilterOverrides) => void;
  onClear: () => void;
}

const LOCATIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Any country" },
  { value: "US", label: "United States" },
  { value: "GB", label: "United Kingdom" },
  { value: "CA", label: "Canada" },
  { value: "AU", label: "Australia" },
  { value: "DE", label: "Germany" },
  { value: "FR", label: "France" },
  { value: "JP", label: "Japan" },
];

const SLIDER_MAX = 2000;
const SLIDER_STEP = 10;

function parseAmount(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

export function FilterRail({ plan, activeCount, onPatch, onClear }: FilterRailProps) {
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;

  function commitMin(text: string) {
    onPatch({ priceMin: parseAmount(text) });
  }

  function commitMax(text: string) {
    onPatch({ priceMax: parseAmount(text) });
  }

  function toggleCondition(condition: Condition) {
    const next = plan.conditions.includes(condition)
      ? plan.conditions.filter((item) => item !== condition)
      : [...plan.conditions, condition];
    onPatch({ conditions: next });
  }

  return (
    <div className="rail" aria-label="Filters">
      <div className="rail-section flex items-center justify-between">
        <span className="label">Filters{activeCount > 0 ? ` · ${activeCount}` : ""}</span>
        <button
          type="button"
          onClick={onClear}
          disabled={activeCount === 0}
          className="text-[12px] text-muted underline decoration-line-strong underline-offset-4 hover:text-ink disabled:opacity-40 disabled:no-underline"
        >
          Clear all
        </button>
      </div>

      <section className="rail-section" aria-labelledby={id("price-heading")}>
        <h2 id={id("price-heading")} className="label mb-3">
          Price · {plan.currency}
        </h2>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={id("price-min")} className="sr-only">
              Minimum price
            </label>
            <input
              key={`min-${plan.priceMin ?? "any"}`}
              id={id("price-min")}
              className="field text-[13px]"
              inputMode="decimal"
              placeholder="Min"
              defaultValue={plan.priceMin ?? ""}
              onBlur={(event) => commitMin(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </div>
          <span className="text-faint">–</span>
          <div className="min-w-0 flex-1">
            <label htmlFor={id("price-max")} className="sr-only">
              Maximum price
            </label>
            <input
              key={`max-${plan.priceMax ?? "any"}`}
              id={id("price-max")}
              className="field text-[13px]"
              inputMode="decimal"
              placeholder="Max"
              defaultValue={plan.priceMax ?? ""}
              onBlur={(event) => commitMax(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor={id("price-min-range")} className="flex items-center justify-between text-[11.5px] text-muted">
            <span>Min</span>
            <span className="price">{plan.priceMin ?? "any"}</span>
          </label>
          <input
            id={id("price-min-range")}
            type="range"
            className="range"
            min={0}
            max={SLIDER_MAX}
            step={SLIDER_STEP}
            value={Math.min(plan.priceMin ?? 0, SLIDER_MAX)}
            onChange={(event) => {
              const next = Number(event.target.value);
              onPatch({ priceMin: next <= 0 ? null : next });
            }}
          />
        </div>
        <div>
          <label htmlFor={id("price-max-range")} className="flex items-center justify-between text-[11.5px] text-muted">
            <span>Max</span>
            <span className="price">{plan.priceMax ?? "any"}</span>
          </label>
          <input
            id={id("price-max-range")}
            type="range"
            className="range"
            min={0}
            max={SLIDER_MAX}
            step={SLIDER_STEP}
            value={plan.priceMax === undefined ? SLIDER_MAX : Math.min(plan.priceMax, SLIDER_MAX)}
            onChange={(event) => {
              const next = Number(event.target.value);
              onPatch({ priceMax: next >= SLIDER_MAX ? null : next });
            }}
          />
        </div>
      </section>

      <section className="rail-section" aria-labelledby={id("condition-heading")}>
        <h2 id={id("condition-heading")} className="label mb-2.5">
          Condition
        </h2>
        <div className="space-y-2">
          {CONDITIONS.map((condition) => (
            <label key={condition} className="flex cursor-pointer items-center gap-2.5 text-[13px]">
              <input
                type="checkbox"
                checked={plan.conditions.includes(condition)}
                onChange={() => toggleCondition(condition)}
                className="h-4 w-4 shrink-0 cursor-pointer"
                style={{ accentColor: "var(--color-accent)" }}
              />
              {CONDITION_LABELS[condition]}
            </label>
          ))}
        </div>
      </section>

      <section className="rail-section" aria-labelledby={id("format-heading")}>
        <h2 id={id("format-heading")} className="label mb-2.5">
          Buying format
        </h2>
        <div role="group" aria-labelledby={id("format-heading")} className="flex gap-1 rounded-lg bg-sunk p-1">
          {BUYING_FORMATS.map((format: BuyingFormat) => {
            const active = plan.buyingFormat === format;
            return (
              <button
                key={format}
                type="button"
                aria-pressed={active}
                onClick={() => onPatch({ buyingFormat: format })}
                className={`flex-1 rounded-md px-1.5 py-1.5 text-[11.5px] font-medium leading-tight ${
                  active ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                {FORMAT_LABELS[format]}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rail-section space-y-2.5" aria-labelledby={id("shipping-heading")}>
        <h2 id={id("shipping-heading")} className="label mb-2.5">
          Shipping &amp; pickup
        </h2>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px]">
          <input
            type="checkbox"
            checked={plan.freeShippingOnly}
            onChange={(event) => onPatch({ freeShippingOnly: event.target.checked })}
            className="h-4 w-4 shrink-0 cursor-pointer"
            style={{ accentColor: "var(--color-accent)" }}
          />
          Free shipping only
        </label>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px]">
          <input
            type="checkbox"
            checked={plan.localPickupOnly}
            onChange={(event) =>
              onPatch({
                localPickupOnly: event.target.checked,
                pickupZip: event.target.checked ? plan.pickupZip ?? null : null,
              })
            }
            className="h-4 w-4 shrink-0 cursor-pointer"
            style={{ accentColor: "var(--color-accent)" }}
          />
          Local pickup nearby
        </label>
        {plan.localPickupOnly ? (
          <div>
            <label htmlFor={id("pickup-zip")} className="mb-1 block text-[11.5px] text-muted">
              ZIP for pickup radius (eBay needs one)
            </label>
            <input
              key={`zip-${plan.pickupZip ?? "none"}`}
              id={id("pickup-zip")}
              className="field text-[13px]"
              inputMode="numeric"
              placeholder="e.g. 10001"
              maxLength={10}
              defaultValue={plan.pickupZip ?? ""}
              onBlur={(event) => {
                const next = event.target.value.trim();
                onPatch({ pickupZip: next ? next : null });
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </div>
        ) : null}
      </section>

      <section className="rail-section" aria-labelledby={id("location-heading")}>
        <h2 id={id("location-heading")} className="label mb-2">
          Ships from
        </h2>
        <label htmlFor={id("location-select")} className="sr-only">
          Seller country
        </label>
        <select
          id={id("location-select")}
          className="field text-[13px]"
          value={plan.location ?? ""}
          onChange={(event) => onPatch({ location: event.target.value ? event.target.value : null })}
        >
          {LOCATIONS.map((location) => (
            <option key={location.value} value={location.value}>
              {location.label}
            </option>
          ))}
        </select>
      </section>

      <section className="rail-section" aria-labelledby={id("sort-heading")}>
        <h2 id={id("sort-heading")} className="label mb-2">
          Sort by
        </h2>
        <label htmlFor={id("sort-select")} className="sr-only">
          Sort results
        </label>
        <select
          id={id("sort-select")}
          className="field text-[13px]"
          value={plan.sort}
          onChange={(event) => {
            const next = SORTS.find((option) => option === event.target.value);
            if (next) onPatch({ sort: next });
          }}
        >
          {SORTS.map((option) => (
            <option key={option} value={option}>
              {SORT_LABELS[option]}
            </option>
          ))}
        </select>
      </section>
    </div>
  );
}
