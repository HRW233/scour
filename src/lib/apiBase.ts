/**
 * Origin for the search API.
 *
 * Same-origin deployments (the default) use "", so requests go to /api/*.
 * A static build hosted somewhere without a server (for example GitHub Pages)
 * sets NEXT_PUBLIC_API_BASE to the origin that does run the routes.
 */
export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(/\/+$/, "");
