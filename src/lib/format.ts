import type { BuyingFormat, Condition, DealLabel, SortKey, Source } from "./types";

export const CONDITION_LABELS: Record<Condition, string> = {
  new: "New",
  used: "Used",
  refurbished: "Refurbished",
  "for-parts": "For parts",
};

export const SORT_LABELS: Record<SortKey, string> = {
  "deal-score": "Deal score",
  "best-match": "Best match",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  "ending-soon": "Ending soon",
};

export const FORMAT_LABELS: Record<BuyingFormat, string> = {
  any: "Any format",
  "buy-now": "Buy it now",
  auction: "Auction",
};

export const SOURCE_LABELS: Record<Source, string> = {
  ebay: "eBay",
  web: "Web",
};

export const DEAL_LABELS: Record<DealLabel, string> = {
  great: "Great deal",
  fair: "Fair price",
  above: "Above market",
};

export function formatMoney(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: value % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatClock(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toISOString().slice(11, 19);
  }
}

export function formatShortDate(iso: string | undefined): string {
  if (!iso) return "—";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(time));
  } catch {
    return iso;
  }
}

export function formatAge(timestamp: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value.toFixed(value % 1 === 0 ? 0 : 1)}%`;
}

/** Position of a price on the "vs median" bar, 0..100. */
export function medianBarPosition(total: number | null, median: number | null): number | null {
  if (total === null || median === null || median <= 0) return null;
  const ratio = total / median;
  return Math.max(2, Math.min(98, ((ratio - 0.4) / 1.2) * 100));
}
