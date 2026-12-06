/**
 * Cross-origin access for the static GitHub Pages build, which has no server
 * of its own and calls this API from https://hrw233.github.io.
 *
 * Only the listed origins get a header back; anything else keeps the default
 * same-origin behaviour. No credentials or cookies are involved.
 */
const ALLOWED_ORIGINS = new Set(["https://hrw233.github.io"]);

export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function corsPreflight(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}
