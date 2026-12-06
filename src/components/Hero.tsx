"use client";

import { SearchForm } from "./SearchForm";
import { CloseIcon } from "./Icons";

interface HeroProps {
  busy: boolean;
  recent: string[];
  onSubmit: (query: string) => void;
  onDismissRecent: (query: string) => void;
}

const EXAMPLES = [
  "cheap used Nikon 50mm lens under $120",
  "vintage Pyrex mixing bowl set",
  "standing desk 60 inch, local pickup near me",
  "rare Nintendo 64 games",
  "leather camera strap, free shipping",
];

export function Hero({ busy, recent, onSubmit, onDismissRecent }: HeroProps) {
  return (
    <section className="shell pb-8 pt-10 sm:pt-16" aria-labelledby="hero-title">
      <p className="label flex items-center gap-2">
        <span className="status-dot" aria-hidden />
        eBay Browse API + live web results
      </p>
      <h1
        id="hero-title"
        className="mt-4 max-w-4xl text-[clamp(2.3rem,6vw,4rem)] font-semibold leading-[0.98] tracking-[-0.04em]"
      >
        What are you
        <br className="sm:hidden" /> scouring for?
      </h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">
        Say it how you would say it out loud. SCOUR reads the price ceiling, condition and format, then ranks live
        eBay listings and web hits by real total cost — shipping included.
      </p>

      <div className="mt-6 max-w-3xl">
        <SearchForm activeQuery="" busy={busy} variant="hero" onSubmit={onSubmit} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="label mr-1">Try</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => onSubmit(example)}
            className="chip border-dashed text-[12.5px] text-muted hover:border-ink hover:text-ink"
          >
            {example}
          </button>
        ))}
      </div>

      {recent.length > 0 ? (
        <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Recent searches">
          <span className="label mr-1">Recent</span>
          {recent.map((item) => (
            <span key={item} className="chip gap-1 pr-1.5">
              <button
                type="button"
                onClick={() => onSubmit(item)}
                className="max-w-[240px] truncate text-left hover:text-accent sm:max-w-[340px]"
                title={item}
              >
                {item}
              </button>
              <button
                type="button"
                onClick={() => onDismissRecent(item)}
                aria-label={`Dismiss recent search: ${item}`}
                className="chip-remove"
              >
                <CloseIcon width={12} height={12} />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <p className="mt-8 max-w-2xl border-l-2 border-line-strong pl-3 text-[12.5px] leading-relaxed text-muted">
        Prices and availability change constantly. Every card links straight to its source, and the listing page is
        always the source of truth.
      </p>
    </section>
  );
}
