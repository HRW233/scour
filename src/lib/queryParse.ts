/**
 * Rule-based natural-language query parser. No LLM required, no hidden magic:
 * every inferred filter is surfaced to the user as an editable chip.
 */
import type {
  BuyingFormat,
  Condition,
  FilterOverrides,
  SearchPlan,
  SortKey,
} from "./types";
import { BUYING_FORMATS, CONDITIONS, SORTS } from "./types";
import { toNumber, truncate } from "./text";

const CURRENCY_BY_SYMBOL: Record<string, string> = {
  $: "USD",
  "£": "GBP",
  "€": "EUR",
  "¥": "JPY",
};

const COUNTRY_BY_WORD: Array<[RegExp, string]> = [
  [/\b(?:us|usa|u\.s\.|united states|america|american)\s*(?:only|sellers?)?\b/i, "US"],
  [/\b(?:uk|u\.k\.|united kingdom|britain|british|england)\b/i, "GB"],
  [/\bcanada|canadian\b/i, "CA"],
  [/\baustralia|australian\b/i, "AU"],
  [/\bgermany|german\b/i, "DE"],
  [/\bjapan|japanese\b/i, "JP"],
  [/\bfrance|french\b/i, "FR"],
  [/\bitaly|italian\b/i, "IT"],
  [/\bspain|spanish\b/i, "ES"],
];

const CONDITION_WORDS: Array<[RegExp, Condition]> = [
  [/\b(?:brand[\s-]?new|new[\s-]in[\s-]box|sealed|unopened|mint[\s-]in[\s-]box)\b/gi, "new"],
  [/\bnew\b(?!\s+(?:york|zealand|orleans|balance|era|england|jersey|mexico))/gi, "new"],
  [/\b(?:used|pre[\s-]?owned|second[\s-]?hand|gently[\s-]?used)\b/gi, "used"],
  [/\b(?:refurbished|refurb|renewed|reconditioned)\b/gi, "refurbished"],
  [/\b(?:for[\s-]parts|parts[\s-]only|spares[\s-]or[\s-]repairs|broken|as[\s-]is|untested)\b/gi, "for-parts"],
];

const BUYING_WORDS: Array<[RegExp, BuyingFormat]> = [
  [/\b(?:auction|auctions|bidding|bid)\b/gi, "auction"],
  [/\b(?:buy[\s-]?it[\s-]?now|buy[\s-]?now|fixed[\s-]?price|bin)\b/gi, "buy-now"],
];

const SORT_WORDS: Array<[RegExp, SortKey]> = [
  [/\b(?:cheapest|lowest[\s-]price|least[\s-]expensive)\b/gi, "price-asc"],
  [/\b(?:most[\s-]expensive|highest[\s-]price|priciest)\b/gi, "price-desc"],
  [/\b(?:ending[\s-]?soon(?:est)?|auctions[\s-]ending)\b/gi, "ending-soon"],
  [/\b(?:best[\s-]match|most[\s-]relevant)\b/gi, "best-match"],
];

const FILLER =
  /\b(?:please|looking\s+for|looking|i\s+need|i\s+want|help\s+me\s+find|find\s+me|find|want|need|search(?:ing)?\s+for|cheap(?:est)?|affordable|bargain|deal|deals|buy|purchase|shopping\s+for|any|some|good|great)\b/gi;

interface Numberish {
  value: number;
  raw: string;
}

function extractPrice(text: string, currency: string): {
  priceMin?: number;
  priceMax?: number;
  rest: string;
} {
  let rest = text;
  let priceMin: number | undefined;
  let priceMax: number | undefined;

  const num = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;
  const symbol = "[$£€¥]?";

  const take = (amount: Numberish) => {
    if (priceMax === undefined) priceMax = amount.value;
    else priceMax = Math.min(priceMax, amount.value);
  };

  // Explicit ranges: "$40-$80", "between 40 and 80 dollars".
  const range = new RegExp(
    `${symbol}\\s*${num}\\s*(?:-|–|—|to|and)\\s*${symbol}\\s*${num}(?:\\s*(?:dollars|bucks|usd|gbp|eur))?`,
    "i",
  );
  const rangeMatch = rest.match(range);
  if (rangeMatch) {
    const low = toNumber(rangeMatch[1] ?? null);
    const high = toNumber(rangeMatch[2] ?? null);
    if (low !== null && high !== null) {
      priceMin = Math.min(low, high);
      priceMax = Math.max(low, high);
      rest = rest.replace(rangeMatch[0], " ");
    }
  }

  // Ceilings: "under $120", "below 120", "max £80", "< $50".
  const maxPatterns = [
    new RegExp(
      `\\b(?:under|below|less\\s+than|cheaper\\s+than|up\\s+to|max(?:imum)?(?:\\s+of)?|no\\s+more\\s+than|at\\s+most|<)\\s*${symbol}\\s*${num}(?:\\s*(?:dollars|bucks|usd|gbp|eur))?`,
      "i",
    ),
  ];
  for (const pattern of maxPatterns) {
    const match = rest.match(pattern);
    if (match) {
      const value = toNumber(match[1] ?? null);
      if (value !== null) {
        take({ value, raw: match[0] });
        rest = rest.replace(match[0], " ");
      }
    }
  }

  // Floors: "over $200", "at least 50".
  const minPattern = new RegExp(
    `\\b(?:over|above|more\\s+than|at\\s+least|starting\\s+at|from|>)\\s*${symbol}\\s*${num}(?:\\s*(?:dollars|bucks|usd|gbp|eur))?`,
    "i",
  );
  const minMatch = rest.match(minPattern);
  if (minMatch) {
    const value = toNumber(minMatch[1] ?? null);
    if (value !== null) {
      priceMin = value;
      rest = rest.replace(minMatch[0], " ");
    }
  }

  // A bare amount with a currency symbol is treated as a budget ceiling.
  if (priceMax === undefined) {
    const barePattern = new RegExp(`(?:\\$|£|€|¥)\\s*${num}`, "i");
    const bare = rest.match(barePattern);
    if (bare) {
      const value = toNumber(bare[1] ?? null);
      if (value !== null) {
        take({ value, raw: bare[0] });
        rest = rest.replace(bare[0], " ");
      }
    }
  }

  // Words ("under a hundred") are not guessed at; the chips stay editable.
  if (currency && priceMax !== undefined && priceMin !== undefined && priceMax < priceMin) {
    const swap = priceMax;
    priceMax = priceMin;
    priceMin = swap;
  }

  return { priceMin, priceMax, rest };
}

/** Strip everything decorative once filters have been consumed. */
function cleanupKeywords(input: string): string {
  return input
    .replace(FILLER, " ")
    .replace(/\b(?:with|including|plus)\s+free\s+(?:shipping|postage|delivery)\b/gi, " ")
    .replace(/\b(?:local\s+pick[\s-]?up|pick[\s-]?up\s+only|collect\s+in\s+person|near\s+me|in\s+person)\b/gi, " ")
    .replace(/\b(?:free\s+(?:shipping|postage|delivery)|ships?\s+free)\b/gi, " ")
    .replace(/[,\s]+/g, " ")
    .replace(/^[\s\-–—]+|[\s\-–—]+$/g, "")
    .trim();
}

const EXCLUSION_STOPWORDS = new Set([
  "free",
  "shipping",
  "postage",
  "delivery",
  "local",
  "pickup",
  "collect",
  "auction",
  "buy",
  "now",
  "fixed",
  "price",
  "under",
  "over",
  "below",
  "above",
  "less",
  "more",
  "than",
  "max",
  "minimum",
  "maximum",
  "with",
  "from",
  "only",
  "near",
  "me",
  "please",
  "and",
]);

/** Trim filter words that trail an exclusion, e.g. "not X free shipping". */
function cleanExclusion(rawTerm: string): string {
  const tokens = rawTerm
    .trim()
    .replace(/[.,;]+$/, "")
    .split(/\s+/);
  while (tokens.length > 1 && EXCLUSION_STOPWORDS.has((tokens[tokens.length - 1] ?? "").toLowerCase())) {
    tokens.pop();
  }
  const term = tokens.join(" ").trim();
  if (term.length < 2 || /^\d+$/.test(term)) return "";
  if (tokens.length === 1 && EXCLUSION_STOPWORDS.has(term.toLowerCase())) return "";
  return term;
}

export function parseQuery(rawQuery: string): SearchPlan {
  const raw = rawQuery.trim().replace(/\s+/g, " ");
  let rest = raw;
  const notes: string[] = [];
  const excludeTerms: string[] = [];

  let currency = "USD";
  for (const [symbol, code] of Object.entries(CURRENCY_BY_SYMBOL)) {
    if (rest.includes(symbol)) {
      currency = code;
      break;
    }
  }
  const codeMatch = rest.match(/\b(USD|GBP|EUR|CAD|AUD|JPY)\b/i);
  if (codeMatch?.[1]) currency = codeMatch[1].toUpperCase();

  const price = extractPrice(rest, currency);
  rest = price.rest;

  const conditions: Condition[] = [];
  for (const [pattern, condition] of CONDITION_WORDS) {
    if (pattern.test(rest)) {
      if (!conditions.includes(condition)) conditions.push(condition);
      rest = rest.replace(pattern, " ");
    }
  }

  let buyingFormat: BuyingFormat = "any";
  for (const [pattern, format] of BUYING_WORDS) {
    if (pattern.test(rest)) {
      buyingFormat = format;
      rest = rest.replace(pattern, " ");
    }
  }

  let sort: SortKey = "deal-score";
  for (const [pattern, sortKey] of SORT_WORDS) {
    if (pattern.test(rest)) {
      sort = sortKey;
      rest = rest.replace(pattern, " ");
    }
  }

  const freeShippingOnly = /\b(?:free\s+(?:shipping|postage|delivery)|ships?\s+free|free\s+ship)\b/i.test(rest);
  rest = rest.replace(/\b(?:free\s+(?:shipping|postage|delivery)|ships?\s+free|free\s+ship)\b/gi, " ");

  const localPickupOnly =
    /\b(?:local\s+pick[\s-]?up|pick[\s-]?up\s+only|collect\s+in\s+person|near\s+me|in\s+person|locally)\b/i.test(
      rest,
    );
  rest = rest.replace(
    /\b(?:local\s+pick[\s-]?up\s+only|local\s+pick[\s-]?up|pick[\s-]?up\s+only|collect\s+in\s+person|near\s+me|in\s+person|locally)\b/gi,
    " ",
  );

  let location: string | undefined;
  for (const [pattern, code] of COUNTRY_BY_WORD) {
    if (pattern.test(rest)) {
      location = code;
      notes.push(`Location filter: ${code} only. Change it in the filters if that is not what you meant.`);
      rest = rest.replace(pattern, " ");
      break;
    }
  }

  // Exclusions: "not 3D printed", "no reproductions", "-broken". Capture up to
  // four words, then trim trailing filter vocabulary so "not X free shipping"
  // excludes only X.
  const exclusionPattern = /\b(?:not|no|excluding|exclude|without|except|minus)\s+([a-z0-9][a-z0-9'’+.\-]*(?:\s+[a-z0-9][a-z0-9'’+.\-]*){0,3})/gi;
  for (const match of raw.matchAll(exclusionPattern)) {
    const term = cleanExclusion(match[1] ?? "");
    if (term) excludeTerms.push(term);
  }
  rest = rest.replace(exclusionPattern, " ");
  for (const match of raw.matchAll(/(?:^|\s)-([a-z0-9][\w-]{1,20})/gi)) {
    const term = (match[1] ?? "").trim();
    if (term) excludeTerms.push(term);
  }
  rest = rest.replace(/(?:^|\s)-([a-z0-9][\w-]{1,20})/gi, " ");

  let keywords = cleanupKeywords(rest);
  if (!keywords) {
    keywords = cleanupKeywords(
      raw
        .replace(/\b(?:under|below|over|above|max|maximum)\b/gi, " ")
        .replace(/[$£€¥]\s*\d[\d,.]*/g, " "),
    );
  }
  if (!keywords) keywords = truncate(raw, 80);

  if (localPickupOnly) {
    notes.push(
      "Local pickup needs a ZIP code — add one in the filters to use eBay's pickup search. Until then, US listings are shown.",
    );
  }

  const webAngle = [
    keywords,
    conditions.includes("used") ? "used" : "",
    "price",
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  return {
    rawQuery: raw,
    keywords,
    excludeTerms: [...new Set(excludeTerms.map((term) => term.toLowerCase()))].slice(0, 5),
    priceMin: price.priceMin,
    priceMax: price.priceMax,
    currency,
    conditions,
    buyingFormat,
    location,
    localPickupOnly,
    freeShippingOnly,
    sort,
    webAngle,
    notes,
  };
}

function isCondition(value: unknown): value is Condition {
  return typeof value === "string" && (CONDITIONS as readonly string[]).includes(value);
}

function isBuyingFormat(value: unknown): value is BuyingFormat {
  return typeof value === "string" && (BUYING_FORMATS as readonly string[]).includes(value);
}

function isSort(value: unknown): value is SortKey {
  return typeof value === "string" && (SORTS as readonly string[]).includes(value);
}

function cleanMoney(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value * 100) / 100;
}

/** Merge validated UI overrides on top of the parsed plan. */
export function applyOverrides(plan: SearchPlan, overrides: FilterOverrides): SearchPlan {
  const next: SearchPlan = {
    ...plan,
    conditions: [...plan.conditions],
    excludeTerms: [...plan.excludeTerms],
    notes: [...plan.notes],
  };

  const priceMin = cleanMoney(overrides.priceMin);
  const priceMax = cleanMoney(overrides.priceMax);
  if (priceMin !== undefined) next.priceMin = priceMin ?? undefined;
  if (priceMax !== undefined) next.priceMax = priceMax ?? undefined;
  if (next.priceMin !== undefined && next.priceMax !== undefined && next.priceMin > next.priceMax) {
    const swap = next.priceMin;
    next.priceMin = next.priceMax;
    next.priceMax = swap;
  }

  if (Array.isArray(overrides.conditions)) {
    next.conditions = overrides.conditions.filter(isCondition);
  }
  if (Array.isArray(overrides.excludeTerms)) {
    next.excludeTerms = overrides.excludeTerms
      .filter((term): term is string => typeof term === "string")
      .map((term) => term.trim().toLowerCase())
      .filter((term) => term.length > 1)
      .slice(0, 5);
  }
  if (isBuyingFormat(overrides.buyingFormat)) next.buyingFormat = overrides.buyingFormat;
  if (isSort(overrides.sort)) next.sort = overrides.sort;
  if (typeof overrides.freeShippingOnly === "boolean") next.freeShippingOnly = overrides.freeShippingOnly;
  if (typeof overrides.localPickupOnly === "boolean") next.localPickupOnly = overrides.localPickupOnly;
  if (overrides.location === null) next.location = undefined;
  else if (typeof overrides.location === "string" && /^[A-Z]{2}$/.test(overrides.location)) {
    next.location = overrides.location;
  }
  if (overrides.pickupZip === null) next.pickupZip = undefined;
  else if (typeof overrides.pickupZip === "string" && /^[A-Za-z0-9 -]{3,10}$/.test(overrides.pickupZip)) {
    next.pickupZip = overrides.pickupZip.trim().toUpperCase();
  }

  return next;
}
