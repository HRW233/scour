import { NextResponse } from "next/server";
import { z } from "zod";
import { BUYING_FORMATS, CONDITIONS, SORTS, type ApiErrorBody } from "@/lib/types";
import { performSearch } from "@/lib/searchService";
import { checkRateLimit, clientKey } from "@/lib/rateLimit";
import { corsHeaders, corsPreflight } from "@/lib/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

const FILTER_OVERRIDES = z
  .object({
    priceMin: z.number().min(0).max(1_000_000).nullable().optional(),
    priceMax: z.number().min(0).max(1_000_000).nullable().optional(),
    conditions: z.array(z.enum(CONDITIONS)).max(4).optional(),
    buyingFormat: z.enum(BUYING_FORMATS).optional(),
    location: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable()
      .optional(),
    excludeTerms: z.array(z.string().min(2).max(40)).max(5).optional(),
    localPickupOnly: z.boolean().optional(),
    pickupZip: z
      .string()
      .regex(/^[A-Za-z0-9 -]{3,10}$/)
      .nullable()
      .optional(),
    freeShippingOnly: z.boolean().optional(),
    sort: z.enum(SORTS).optional(),
  })
  .strict();

const SEARCH_BODY = z
  .object({
    query: z.string().trim().min(2).max(300),
    page: z.number().int().min(1).max(20).optional(),
    limit: z.number().int().min(1).max(50).optional(),
    overrides: FILTER_OVERRIDES.optional(),
  })
  .strict();

function errorResponse(status: number, body: ApiErrorBody, headers?: HeadersInit): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export function OPTIONS(request: Request): Response {
  return corsPreflight(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  const rate = checkRateLimit(clientKey(request.headers), RATE_LIMIT, RATE_WINDOW_MS);
  const rateHeaders = {
    "X-RateLimit-Limit": String(RATE_LIMIT),
    "X-RateLimit-Remaining": String(rate.remaining),
    ...corsHeaders(request),
  };

  if (!rate.allowed) {
    return errorResponse(
      429,
      {
        error: {
          code: "rate_limited",
          message: `You have run ${RATE_LIMIT} searches in the last minute. Wait ${rate.retryAfterSeconds}s and try again.`,
          retryable: true,
        },
      },
      { ...rateHeaders, "Retry-After": String(rate.retryAfterSeconds) },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(
      400,
      { error: { code: "invalid_input", message: "Send a JSON body with a query.", retryable: false } },
      rateHeaders,
    );
  }

  const parsed = SEARCH_BODY.safeParse(payload);
  if (!parsed.success) {
    return errorResponse(
      400,
      {
        error: {
          code: "invalid_input",
          message: "Enter at least 2 characters to search, with valid filter values.",
          retryable: false,
        },
      },
      rateHeaders,
    );
  }

  try {
    const outcome = await performSearch(parsed.data);
    if (outcome.kind === "error") {
      return errorResponse(outcome.status, outcome.body, rateHeaders);
    }
    return NextResponse.json(outcome.body, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Search-Cached": outcome.body.cached ? "hit" : "miss",
        ...rateHeaders,
        ...corsHeaders(request),
      },
    });
  } catch {
    return errorResponse(
      500,
      {
        error: {
          code: "internal",
          message: "Something broke on the server while searching. Please retry.",
          retryable: true,
        },
      },
      rateHeaders,
    );
  }
}
