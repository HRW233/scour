"use client";

import { useId, useState, type FormEvent } from "react";
import { ArrowIcon, SearchIcon } from "./Icons";

interface SearchFormProps {
  activeQuery: string;
  busy: boolean;
  variant: "hero" | "bar";
  onSubmit: (query: string) => void;
}

const MIN_LENGTH = 2;

export function SearchForm({ activeQuery, busy, variant, onSubmit }: SearchFormProps) {
  const [value, setValue] = useState(activeQuery);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = `${inputId}-error`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim().replace(/\s+/g, " ");
    if (trimmed.length < MIN_LENGTH) {
      setError("Type at least 2 characters, like “used Nikon 50mm lens under $120”.");
      return;
    }
    setError(null);
    onSubmit(trimmed);
  }

  const isHero = variant === "hero";

  return (
    <form onSubmit={submit} role="search" aria-label="Scour eBay and the web" className="w-full">
      <label htmlFor={inputId} className="sr-only">
        What are you scouring for?
      </label>
      <div
        className={
          isHero
            ? "flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-2 rounded-xl border border-line-strong bg-surface p-2 focus-within:border-ink"
            : "flex items-center gap-2 rounded-lg border border-line-strong bg-surface p-1 focus-within:border-ink"
        }
      >
        <span className={isHero ? "hidden pl-2 text-muted sm:block" : "hidden pl-1.5 text-muted sm:block"}>
          <SearchIcon width={isHero ? 20 : 16} height={isHero ? 20 : 16} />
        </span>
        <input
          id={inputId}
          type="search"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (error) setError(null);
          }}
          placeholder={isHero ? "What are you scouring for?" : "Search again…"}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={300}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={
            isHero
              ? "min-w-0 flex-1 bg-transparent px-2 py-2.5 text-[17px] outline-none placeholder:text-muted"
              : "min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm outline-none placeholder:text-muted"
          }
        />
        <button
          type="submit"
          disabled={busy}
          className={isHero ? "btn btn-primary h-12 px-5 text-sm sm:min-w-[112px]" : "btn btn-primary h-8 px-3 text-xs"}
        >
          {busy ? "Scouring…" : "Scour"}
          <ArrowIcon width={isHero ? 16 : 14} height={isHero ? 16 : 14} />
        </button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-[13px] text-accent">
          {error}
        </p>
      ) : null}
    </form>
  );
}
