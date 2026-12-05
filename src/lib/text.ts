/** Small text helpers shared by parsing, de-duplication and ranking. */

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "for",
  "with",
  "in",
  "on",
  "to",
  "my",
  "me",
  "please",
  "looking",
  "want",
  "need",
  "any",
  "some",
  "that",
  "this",
  "is",
  "are",
  "it",
  "at",
  "by",
  "from",
  "very",
  "really",
  "good",
  "nice",
]);

/** Lowercase word tokens with stopwords and single characters removed. */
export function tokenize(input: string): string[] {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

/** Stable key for near-duplicate title comparison. */
export function titleKey(input: string): string {
  return tokenize(input).sort().join(" ");
}

/** Jaccard similarity over token sets, 0..1. */
export function jaccard(a: readonly string[], b: readonly string[]): number {
  const left = new Set(a);
  const right = new Set(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / (left.size + right.size - shared);
}

/** Registrable-ish domain for grouping web hits ("www.ikea.com" -> "ikea.com"). */
export function domainOf(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const bare = host.startsWith("www.") ? host.slice(4) : host;
    const parts = bare.split(".");
    return parts.length > 2 ? parts.slice(-2).join(".") : bare;
  } catch {
    return "";
  }
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const lower = sorted[mid - 1] ?? 0;
  const upper = sorted[mid] ?? 0;
  return (lower + upper) / 2;
}

export function quantile(sortedValues: readonly number[], q: number): number {
  if (sortedValues.length === 0) return 0;
  const pos = (sortedValues.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const lower = sortedValues[base] ?? 0;
  const upper = sortedValues[base + 1] ?? lower;
  return lower + rest * (upper - lower);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function toNumber(value: string | number | undefined | null): number | null {
  if (value === undefined || value === null) return null;
  const parsed = typeof value === "number" ? value : Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export function truncate(input: string, max: number): string {
  if (input.length <= max) return input;
  return `${input.slice(0, max - 1).trimEnd()}…`;
}

/** Human duration until an ISO date, e.g. "2d 4h", "18m". */
export function timeUntil(iso: string, now: number = Date.now()): string | null {
  const target = Date.parse(iso);
  if (Number.isNaN(target)) return null;
  const diff = target - now;
  if (diff <= 0) return "ended";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}
