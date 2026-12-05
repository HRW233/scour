import type { SourceReason } from "./types";

/**
 * An upstream failure we can classify without leaking response bodies,
 * credentials or stack traces to the client.
 */
export class SourceError extends Error {
  constructor(
    public readonly reason: SourceReason,
    message: string,
  ) {
    super(message);
    this.name = "SourceError";
  }
}

export function classifyFetchError(error: unknown, sourceName: string): SourceError {
  if (error instanceof SourceError) return error;
  if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return new SourceError("timeout", `${sourceName} took too long to respond.`);
  }
  if (error instanceof TypeError) {
    return new SourceError("network", `${sourceName} could not be reached.`);
  }
  return new SourceError("upstream", `${sourceName} returned an unusable response.`);
}

/** Run a promise with a hard deadline so one source can never stall the page. */
export function withDeadline<T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
