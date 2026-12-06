import { NextResponse } from "next/server";
import { ebayConfigured, getEnv, marketplaceCountry, webConfigured } from "@/lib/env";
import { corsHeaders, corsPreflight } from "@/lib/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Proves the deployment is wired. Booleans only — never key values, never
 * fragments, never lengths.
 */
export function OPTIONS(request: Request): Response {
  return corsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  const env = getEnv();
  return NextResponse.json(
    {
      ok: true,
      service: "scour",
      time: new Date().toISOString(),
      sources: {
        ebay: {
          configured: ebayConfigured(env),
          marketplace: env.ebayMarketplaceId,
          country: marketplaceCountry(env.ebayMarketplaceId),
          environment: env.ebayEnv,
        },
        web: {
          configured: webConfigured(env),
          provider: "brave",
        },
      },
      demo: env.demo,
    },
    { headers: { "Cache-Control": "no-store", ...corsHeaders(request) } },
  );
}
