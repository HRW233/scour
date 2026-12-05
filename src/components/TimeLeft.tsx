"use client";

import { useNow } from "@/lib/clock";
import { formatShortDate } from "@/lib/format";
import { timeUntil } from "@/lib/text";

export function TimeLeft({ endsAt, className }: { endsAt: string; className?: string }) {
  const now = useNow();

  if (now === 0) {
    return <span className={className}>ends {formatShortDate(endsAt)}</span>;
  }

  const label = timeUntil(endsAt, now);
  if (!label) return <span className={className}>ends {formatShortDate(endsAt)}</span>;
  if (label === "ended") return <span className={className}>ended</span>;

  return (
    <span className={className}>
      ends in <span className="price">{label}</span>
    </span>
  );
}
