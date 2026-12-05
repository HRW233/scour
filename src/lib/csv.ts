import type { Listing } from "./types";

const HEADERS = [
  "title",
  "source",
  "price",
  "shipping",
  "total",
  "currency",
  "condition",
  "seller",
  "ends",
  "url",
] as const;

function escapeCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function listingsToCsv(listings: Listing[]): string {
  const rows = listings.map((listing) =>
    [
      listing.title,
      listing.source,
      listing.price === null ? "" : String(listing.price),
      listing.shippingCost === null ? "" : String(listing.shippingCost),
      listing.totalPrice === null ? "" : String(listing.totalPrice),
      listing.currency,
      listing.condition ?? "",
      listing.sellerName ?? "",
      listing.endsAt ?? "",
      listing.url,
    ]
      .map((cell) => escapeCell(cell))
      .join(","),
  );
  return [HEADERS.join(","), ...rows].join("\r\n");
}

export function downloadCsv(listings: Listing[], query: string): void {
  const csv = `\uFEFF${listingsToCsv(listings)}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const slug = query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  anchor.href = url;
  anchor.download = `scour-${slug || "results"}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
