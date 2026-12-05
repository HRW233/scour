"use client";

import { useNow } from "@/lib/clock";
import type { SearchResponse } from "@/lib/types";
import { formatAge, formatClock } from "@/lib/format";

export function StatusBar({ data }: { data: SearchResponse | null }) {
  const now = useNow();

  if (!data) return null;

  return (
    <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur">
      <div className="shell flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {data.sources.map((report) => (
            <li key={report.source} className="flex items-center gap-1.5">
              <span className={`status-dot ${report.ok ? "" : "status-dot-off"}`} aria-hidden />
              <span className="label text-[10px] tracking-[0.06em]">
                {report.source === "ebay" ? "eBay" : "Web"}{" "}
                {report.ok
                  ? `${report.count} ${report.count === 1 ? "result" : "results"}`
                  : report.reason === "not-configured"
                    ? "not connected"
                    : "unavailable"}
              </span>
            </li>
          ))}
        </ul>

        <span className="label text-[10px] tracking-[0.06em]">
          Fetched {formatClock(data.fetchedAt)}
          {now > 0 ? ` · ${formatAge(data.fetchedAt, now)}` : ""}
          {data.cached ? " · cached" : ""}
        </span>

        {data.demo ? <span className="label text-[10px] text-accent">Demo data</span> : null}

        <span className="ml-auto hidden text-[10px] leading-tight text-faint sm:block">
          Prices and availability change · the listing page is the source of truth · SCOUR never bids or buys
        </span>
      </div>
    </footer>
  );
}
