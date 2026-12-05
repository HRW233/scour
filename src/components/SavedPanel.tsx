"use client";

import type { SavedSearch } from "@/lib/storage";
import { CONDITION_LABELS, formatMoney } from "@/lib/format";
import { CloseIcon } from "./Icons";

interface SavedPanelProps {
  saved: SavedSearch[];
  recent: string[];
  onRunSaved: (search: SavedSearch) => void;
  onDeleteSaved: (id: string) => void;
  onRunRecent: (query: string) => void;
  onDismissRecent: (query: string) => void;
  onClose: () => void;
}

function describe(entry: SavedSearch): string {
  const parts: string[] = [];
  if (entry.plan?.priceMax !== undefined) parts.push(`under ${formatMoney(entry.plan.priceMax, entry.plan.currency)}`);
  if (entry.plan?.priceMin !== undefined) parts.push(`over ${formatMoney(entry.plan.priceMin, entry.plan.currency)}`);
  if (entry.plan && entry.plan.conditions.length > 0) {
    parts.push(entry.plan.conditions.map((condition) => CONDITION_LABELS[condition].toLowerCase()).join(", "));
  }
  if (entry.plan?.buyingFormat && entry.plan.buyingFormat !== "any") parts.push(entry.plan.buyingFormat.replace("-", " "));
  return parts.length > 0 ? parts.join(" · ") : "no extra filters";
}

export function SavedPanel({
  saved,
  recent,
  onRunSaved,
  onDeleteSaved,
  onRunRecent,
  onDismissRecent,
  onClose,
}: SavedPanelProps) {
  return (
    <section id="saved-panel" aria-label="Saved searches" className="border-b border-line bg-surface">
      <div className="shell grid gap-6 py-5 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="label">Saved searches · {saved.length}</h2>
            <button type="button" className="btn btn-quiet h-7 w-7 p-0" onClick={onClose} aria-label="Close saved searches">
              <CloseIcon width={16} height={16} />
            </button>
          </div>
          {saved.length === 0 ? (
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Nothing saved yet. Run a search, then hit <span className="font-medium text-ink">Save search</span> to keep the
              query and filters here. Everything stays in this browser.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {saved.map((entry) => (
                <li key={entry.id} className="flex items-start gap-2 py-2">
                  <button
                    type="button"
                    onClick={() => onRunSaved(entry)}
                    className="min-w-0 flex-1 text-left text-[13px] leading-snug hover:text-accent"
                  >
                    <span className="block truncate font-medium">{entry.name}</span>
                    <span className="mt-0.5 block text-[11px] text-faint">{describe(entry)}</span>
                  </button>
                  <button
                    type="button"
                    className="chip-remove"
                    aria-label={`Delete saved search: ${entry.name}`}
                    onClick={() => onDeleteSaved(entry.id)}
                  >
                    <CloseIcon width={13} height={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h2 className="label">Recent searches</h2>
          {recent.length === 0 ? (
            <p className="mt-2 text-[12.5px] text-muted">Your last few searches will appear here.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {recent.map((item) => (
                <li key={item} className="chip gap-1 pr-1.5">
                  <button type="button" onClick={() => onRunRecent(item)} className="max-w-[220px] truncate text-left hover:text-accent" title={item}>
                    {item}
                  </button>
                  <button
                    type="button"
                    className="chip-remove"
                    aria-label={`Dismiss recent search: ${item}`}
                    onClick={() => onDismissRecent(item)}
                  >
                    <CloseIcon width={12} height={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-[11px] leading-relaxed text-faint">
            Saved searches, recent searches and the grid/list choice live in this browser&apos;s local storage. No account, no
            server database.
          </p>
        </div>
      </div>
    </section>
  );
}
