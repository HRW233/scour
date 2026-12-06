import type { NextConfig } from "next";

// GitHub Pages serves static files only, so that build exports the UI to /scour
// and calls the API on the deployment that actually runs it.
const staticExport = process.env.NEXT_PUBLIC_PAGES_EXPORT === "1";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Listings are rendered with plain <img loading="lazy"> inside fixed
  // aspect-ratio boxes, so no image optimizer / remotePatterns are needed.
  images: { unoptimized: true },
  ...(staticExport
    ? ({ output: "export", basePath: "/scour", trailingSlash: true } as const)
    : {
        async headers() {
          return [
            {
              source: "/(.*)",
              headers: [
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
