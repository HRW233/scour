"use client";

import Image from "next/image";
import type { Listing } from "@/lib/types";
import { DEAL_LABELS, formatMoney, formatPercent, medianBarPosition } from "@/lib/format";
import { TimeLeft } from "./TimeLeft";
import { ExternalIcon } from "./Icons";

interface ResultCardProps {
  listing: Listing;
  median: number | null;
  view: "grid" | "list";
  onOpen: (listing: Listing) => void;
}

function dealClass(label: Listing["dealLabel"]): string {
  if (label === "great") return "deal-great";
  if (label === "fair") return "deal-fair";
  return "deal-above";
}

function sourceName(listing: Listing): string {
  return listing.source === "ebay" ? "eBay" : listing.sellerName ?? "Web";
}

export function ResultCard({ listing, median, view, onOpen }: ResultCardProps) {
  const total = listing.totalPrice;
  const showTotal = total !== null;
  const barPosition = medianBarPosition(total, median);
  const isList = view === "list";

  return (
    <article className={`card ${isList ? "flex-row" : ""}`}>
      <button
        type="button"
        onClick={() => onOpen(listing)}
        className="card-open absolute inset-0 z-0 cursor-pointer"
        aria-label={`Open details for ${listing.title}, ${formatMoney(showTotal ? total : listing.price, listing.currency)}`}
      />

      <div className={`media pointer-events-none ${isList ? "w-[118px] shrink-0 sm:w-[176px]" : ""}`}>
        {listing.imageUrl ? (
          <Image
            src={listing.imageUrl}
            alt={listing.title}
            fill
            sizes={isList ? "176px" : "(max-width: 640px) 92vw, (max-width: 1100px) 44vw, 300px"}
            className="object-contain"
            unoptimized
          />
        ) : (
          <div className="media-empty" aria-hidden>
            <span>No image</span>
          </div>
        )}
        <div className="absolute left-2 top-2 z-10 flex flex-wrap gap-1">
          <span className="badge">{sourceName(listing)}</span>
          {listing.demo ? <span className="badge bg-accent">Demo data</span> : null}
        </div>
      </div>

      <div className="pointer-events-none relative z-10 flex min-w-0 flex-1 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {listing.dealLabel ? (
            <span className={`chip px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.04em] ${dealClass(listing.dealLabel)}`}>
              {DEAL_LABELS[listing.dealLabel]}
              {listing.dealDeltaPct !== null ? (
                <span className="opacity-80">
                  {listing.dealDeltaPct < 0 ? `${Math.abs(listing.dealDeltaPct)}% under` : `${listing.dealDeltaPct}% over`}
                </span>
              ) : null}
            </span>
          ) : null}
          {listing.condition ? <span className="chip-meta">{listing.condition}</span> : null}
          {listing.buyingFormat === "auction" ? (
            <span className="chip-meta text-accent">
              Auction{typeof listing.bidCount === "number" ? ` · ${listing.bidCount} bids` : ""}
            </span>
          ) : null}
        </div>

        <h3 className="line-clamp-2 text-[13.5px] font-medium leading-snug">{listing.title}</h3>

        {listing.source === "web" && listing.snippet ? (
          <p className="line-clamp-2 text-[11.5px] leading-snug text-muted">{listing.snippet}</p>
        ) : null}

        <div className="mt-auto pt-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="label">{showTotal ? "Total" : listing.price !== null ? "Price" : "No price"}</span>
            <span className="price text-[19px] font-semibold leading-none">
              {formatMoney(showTotal ? total : listing.price, listing.currency)}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted">
            {listing.price !== null ? `Item ${formatMoney(listing.price, listing.currency)}` : "Price not listed"}
            <span className="mx-1 text-line-strong">·</span>
            {listing.shippingCost === null
              ? "shipping unknown"
              : listing.shippingCost === 0
                ? "free shipping"
                : `+ ${formatMoney(listing.shippingCost, listing.currency)} shipping`}
          </p>

          {barPosition !== null ? (
            <div className="deal-bar mt-1.5 w-[132px]" aria-hidden>
              <span style={{ left: `${barPosition}%` }} />
            </div>
          ) : null}

          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted">
            {listing.sellerFeedbackPercent !== undefined ? (
              <span>{formatPercent(listing.sellerFeedbackPercent)} seller</span>
            ) : null}
            {listing.location ? <span className="truncate">{listing.location}</span> : null}
            {listing.endsAt ? <TimeLeft endsAt={listing.endsAt} /> : null}
          </div>

          {listing.why.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1" aria-label="Why this result">
              {listing.why.map((reason) => (
                <li key={reason} className="rounded border border-line px-1.5 py-0.5 text-[10px] leading-tight text-muted">
                  {reason}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-2 flex items-center justify-between gap-2">
            {listing.alsoSeen.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpen(listing)}
                className="pointer-events-auto text-[10.5px] text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
              >
                also seen on {listing.alsoSeen.length} {listing.alsoSeen.length === 1 ? "page" : "pages"}
              </button>
            ) : (
              <span />
            )}
            <a
              href={listing.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="pointer-events-auto inline-flex items-center gap-1 text-[11px] font-medium text-ink hover:text-accent"
            >
              Open
              <ExternalIcon width={12} height={12} />
              <span className="sr-only"> on {listing.source === "ebay" ? "eBay" : "the web"}</span>
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
