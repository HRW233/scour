"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Listing } from "@/lib/types";
import {
  DEAL_LABELS,
  formatClock,
  formatMoney,
  formatPercent,
  formatShortDate,
  medianBarPosition,
} from "@/lib/format";
import { copyToClipboard } from "@/lib/clipboard";
import { CheckIcon, CloseIcon, CopyIcon, ExternalIcon } from "./Icons";
import { TimeLeft } from "./TimeLeft";

interface DetailDrawerProps {
  listing: Listing;
  median: number | null;
  comparableCount: number;
  onClose: () => void;
}

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2 last:border-b-0">
      <dt className="text-[11px] uppercase tracking-[0.08em] text-faint">{label}</dt>
      <dd className="max-w-[62%] text-right text-[12.5px] leading-snug">{children}</dd>
    </div>
  );
}

export function DetailDrawer({ listing, median, comparableCount, onClose }: DetailDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const images = listing.images.length > 0 ? listing.images : listing.imageUrl ? [listing.imageUrl] : [];
  const currentImage = images[activeImage] ?? images[0];

  useEffect(() => {
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  async function handleCopy() {
    const success = await copyToClipboard(listing.url);
    setCopied(success);
    if (success) window.setTimeout(() => setCopied(false), 2000);
  }

  const barPosition = medianBarPosition(listing.totalPrice, median);
  const priceLabel = listing.totalPrice !== null ? "Total" : listing.price !== null ? "Price" : "No price";

  return (
    <>
      <button
        type="button"
        className="drawer-overlay"
        aria-label="Close details"
        tabIndex={-1}
        onClick={onClose}
      />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="badge">{listing.source === "ebay" ? "eBay listing" : "Web result"}</span>
            {listing.demo ? <span className="badge bg-accent">Demo data</span> : null}
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="btn btn-quiet h-8 w-8 p-0" aria-label="Close details">
            <CloseIcon width={18} height={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {currentImage ? (
            <div className="relative mt-4 aspect-[4/3] overflow-hidden rounded-lg border border-line bg-sunk">
              <Image
                src={currentImage}
                alt={listing.title}
                fill
                sizes="560px"
                className="object-contain"
                unoptimized
              />
            </div>
          ) : (
            <div className="relative mt-4 aspect-[4/3] overflow-hidden rounded-lg border border-line bg-sunk">
              <div className="media-empty">
                <span>No image provided</span>
              </div>
            </div>
          )}

          {images.length > 1 ? (
            <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar">
              {images.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  aria-label={`Show image ${index + 1}`}
                  aria-pressed={index === activeImage}
                  className={`relative h-14 w-16 shrink-0 overflow-hidden rounded border bg-sunk ${
                    index === activeImage ? "border-accent" : "border-line"
                  }`}
                >
                  <Image src={image} alt="" fill sizes="64px" className="object-cover" unoptimized />
                </button>
              ))}
            </div>
          ) : null}

          <h2 id="detail-title" className="mt-4 text-[19px] font-semibold leading-snug tracking-[-0.01em]">
            {listing.title}
          </h2>

          <div className="mt-3 rounded-lg border border-line bg-surface p-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="label">{priceLabel}</span>
              <span className="price text-[26px] font-semibold leading-none">
                {formatMoney(listing.totalPrice ?? listing.price, listing.currency)}
              </span>
            </div>
            <dl className="mt-3">
              <MetaRow label="Item price">{formatMoney(listing.price, listing.currency)}</MetaRow>
              <MetaRow label="Shipping">
                {listing.shippingCost === null ? (
                  <span className="text-faint">Unknown — check the listing</span>
                ) : listing.shippingCost === 0 ? (
                  "Free"
                ) : (
                  formatMoney(listing.shippingCost, listing.currency)
                )}
              </MetaRow>
              <MetaRow label="Total">
                {listing.totalPrice === null ? (
                  <span className="text-faint">Not calculated — shipping unknown</span>
                ) : (
                  formatMoney(listing.totalPrice, listing.currency)
                )}
              </MetaRow>
            </dl>
          </div>

          <div className="mt-3 rounded-lg border border-line bg-surface p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="label">Deal check</span>
              {listing.dealLabel ? (
                <span
                  className={`chip px-2 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.04em] ${
                    listing.dealLabel === "great"
                      ? "deal-great"
                      : listing.dealLabel === "fair"
                        ? "deal-fair"
                        : "deal-above"
                  }`}
                >
                  {DEAL_LABELS[listing.dealLabel]}
                </span>
              ) : null}
            </div>
            {barPosition !== null && median !== null ? (
              <>
                <div className="deal-bar mt-3" aria-hidden>
                  <span style={{ left: `${barPosition}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[10px] uppercase tracking-[0.06em] text-faint">
                  <span>{formatMoney(median * 0.6, listing.currency)}</span>
                  <span>median {formatMoney(median, listing.currency)}</span>
                </div>
              </>
            ) : null}
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              {listing.dealLabel && median !== null
                ? `Compared with a median total of ${formatMoney(median, listing.currency)} across ${comparableCount} comparable listings after removing outliers.`
                : "No deal label: fewer than four comparable total prices are available, so a comparison would be noise."}
            </p>
          </div>

          <dl className="mt-3 rounded-lg border border-line bg-surface p-3">
            <MetaRow label="Source">
              {listing.source === "ebay" ? "eBay Browse API" : listing.sellerName ?? "Web search"}
            </MetaRow>
            <MetaRow label="Condition">{listing.condition ?? "Not stated"}</MetaRow>
            <MetaRow label="Format">
              {listing.buyingFormat === "auction" ? "Auction" : listing.buyingFormat === "buy-now" ? "Buy it now" : "Not stated"}
            </MetaRow>
            <MetaRow label="Seller">
              {listing.sellerName ?? "—"}
              {listing.sellerFeedbackPercent !== undefined ? ` · ${formatPercent(listing.sellerFeedbackPercent)}` : ""}
            </MetaRow>
            <MetaRow label="Feedback">{listing.sellerFeedback !== undefined ? listing.sellerFeedback.toLocaleString("en-US") : "—"}</MetaRow>
            <MetaRow label="Location">{listing.location ?? "—"}</MetaRow>
            <MetaRow label="Bids">{typeof listing.bidCount === "number" ? listing.bidCount : "—"}</MetaRow>
            <MetaRow label="Ends">
              {listing.endsAt ? (
                <span>
                  {formatShortDate(listing.endsAt)} <TimeLeft endsAt={listing.endsAt} className="text-faint" />
                </span>
              ) : (
                "—"
              )}
            </MetaRow>
            <MetaRow label="Currency">{listing.currency}</MetaRow>
            <MetaRow label="Fetched">{formatClock(listing.fetchedAt)}</MetaRow>
          </dl>

          {listing.alsoSeen.length > 0 ? (
            <div className="mt-3 rounded-lg border border-line bg-surface p-3">
              <h3 className="label mb-2">Also seen</h3>
              <ul className="space-y-2">
                {listing.alsoSeen.map((item) => (
                  <li key={item.url} className="text-[12.5px] leading-snug">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex items-start gap-1 text-ink hover:text-accent"
                    >
                      <span>
                        {item.title}
                        <span className="ml-1 text-faint">({item.domain})</span>
                      </span>
                      <ExternalIcon width={12} height={12} className="mt-1 shrink-0" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="mt-4 text-[11.5px] leading-relaxed text-faint">
            Prices, shipping and availability can change at any time. This card is a snapshot from {formatClock(listing.fetchedAt)}; the
            listing page is the source of truth. SCOUR never bids, buys or takes payment.
          </p>
        </div>

        <div className="flex gap-2 border-t border-line bg-paper px-4 py-3">
          <a
            href={listing.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="btn btn-accent flex-1"
          >
            {listing.source === "ebay" ? "Open on eBay" : "Open the page"}
            <ExternalIcon width={14} height={14} />
          </a>
          <button type="button" className="btn" onClick={handleCopy}>
            {copied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      </aside>
    </>
  );
}
