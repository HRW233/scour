/**
 * DEMO DATA — only ever returned when DEMO=1 and no real source is configured.
 * It exists so the UI can be built and reviewed locally without API keys.
 * It must never be enabled on a public deployment.
 */
import type { Listing, SearchPlan } from "./types";

const DEMO_SELLERS = ["outdoor_optics", "retro_games_jp", "kitchenware_co", "deskworks_usa", "camera_house_uk"];

export function demoListings(plan: SearchPlan, fetchedAt: number): Listing[] {
  const seed = plan.keywords.length || 1;
  const labels = [
    "Very good condition, ships same day",
    "Complete with original box and inserts",
    "Tested and working, light wear",
    "Open box return, full kit",
    "Estate find, sold as pictured",
  ];
  const conditions = ["Pre-owned", "Pre-owned", "Used", "Open box", "For parts"];
  const shipping = [0, 4.95, 8.5, null, 12];

  return Array.from({ length: 12 }, (_, index) => {
    const base = 38 + ((seed * 17 + index * 29) % 120);
    const price = Math.round((base + (index % 3) * 7.5) * 100) / 100;
    const ship = shipping[index % shipping.length] ?? null;
    const isAuction = index % 4 === 3;

    return {
      id: `demo:${index + 1}`,
      source: "ebay",
      title: `DEMO — ${plan.keywords || "Search"} listing ${index + 1}`,
      url: "https://www.ebay.com/",
      imageUrl: undefined,
      images: [],
      price,
      shippingCost: ship,
      totalPrice: ship === null ? null : Math.round((price + ship) * 100) / 100,
      currency: plan.currency,
      condition: conditions[index % conditions.length] ?? "Pre-owned",
      buyingFormat: isAuction ? "auction" : "buy-now",
      sellerName: DEMO_SELLERS[index % DEMO_SELLERS.length] ?? "demo_seller",
      sellerFeedback: 120 + index * 37,
      sellerFeedbackPercent: 97 + (index % 3),
      location: index % 2 === 0 ? "Portland, OR" : "Leeds, GB",
      endsAt: isAuction ? new Date(fetchedAt + (index + 1) * 3_600_000).toISOString() : undefined,
      bidCount: isAuction ? 3 + index : undefined,
      snippet: labels[index % labels.length],
      fetchedAt,
      relevanceScore: 0,
      dealScore: null,
      dealLabel: null,
      dealDeltaPct: null,
      why: [],
      alsoSeen:
        index === 0
          ? [
              {
                title: `DEMO — ${plan.keywords} buying guide`,
                url: "https://example.com/",
                source: "web",
                domain: "example.com",
                snippet: "Demo web result, not a real page.",
              },
            ]
          : [],
      demo: true,
    } satisfies Listing;
  });
}
