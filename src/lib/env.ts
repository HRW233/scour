/**
 * Server-only environment access. Never import this from a client component:
 * these values must not reach the browser bundle.
 */

export interface ServerEnv {
  ebayClientId: string;
  ebayClientSecret: string;
  ebayMarketplaceId: string;
  ebayEnv: "production" | "sandbox";
  webSearchApiKey: string;
  demo: boolean;
}

const MARKETPLACES = new Set([
  "EBAY_US",
  "EBAY_GB",
  "EBAY_CA",
  "EBAY_AU",
  "EBAY_DE",
  "EBAY_FR",
  "EBAY_IT",
  "EBAY_ES",
  "EBAY_IE",
  "EBAY_NL",
  "EBAY_AT",
  "EBAY_CH",
  "EBAY_JP",
  "EBAY_HK",
  "EBAY_SG",
]);

export function getEnv(): ServerEnv {
  const marketplaceRaw = (process.env.EBAY_MARKETPLACE_ID ?? "").trim().toUpperCase();
  return {
    ebayClientId: (process.env.EBAY_CLIENT_ID ?? "").trim(),
    ebayClientSecret: (process.env.EBAY_CLIENT_SECRET ?? "").trim(),
    ebayMarketplaceId: MARKETPLACES.has(marketplaceRaw) ? marketplaceRaw : "EBAY_US",
    ebayEnv: (process.env.EBAY_ENV ?? "").trim().toLowerCase() === "sandbox" ? "sandbox" : "production",
    webSearchApiKey: (process.env.WEB_SEARCH_API_KEY ?? "").trim(),
    demo: process.env.DEMO === "1",
  };
}

export function ebayConfigured(env: ServerEnv = getEnv()): boolean {
  return env.ebayClientId.length > 0 && env.ebayClientSecret.length > 0;
}

export function webConfigured(env: ServerEnv = getEnv()): boolean {
  return env.webSearchApiKey.length > 0;
}

/** "EBAY_GB" -> "GB". Used for location and pickup filters. */
export function marketplaceCountry(marketplaceId: string): string {
  const suffix = marketplaceId.replace(/^EBAY_/, "");
  return /^[A-Z]{2}$/.test(suffix) ? suffix : "US";
}
