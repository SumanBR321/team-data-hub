import { createHash } from "node:crypto";
import { log } from "@/lib/log";

// Shared plumbing for the four provider clients (architecture.md §1.3, D-28).
// Collect modules ONLY talk to the network and return what they received, unparsed.
// Storing (store/raw.ts) and understanding (process/*) happen elsewhere.

export type Provider = "github" | "osv" | "kev" | "epss";

// One provider response exactly as received. `text` is the body byte-for-byte as a string.
export type RawResponse = {
  provider: Provider;
  requestKey: string; // stable name for "what was asked", e.g. "osv:vuln:GHSA-…"
  httpStatus: number;
  text: string;
};

// Network failure, timeout or a response we refuse (too large). HTTP error codes are NOT thrown:
// a 404 or 500 is still a real answer, returned and stored, and the caller decides what it means.
export class ProviderError extends Error {
  constructor(
    readonly provider: Provider,
    message: string,
  ) {
    super(`${provider}: ${message}`);
    this.name = "ProviderError";
  }
}

// Everything a client needs from outside, passed in so tests can replace it (no real network in tests).
export type CollectDeps = {
  fetch?: typeof fetch;
  githubToken?: string;
  timeoutMs?: number;
};

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export async function request(
  provider: Provider,
  requestKey: string,
  url: string,
  init: RequestInit,
  deps: CollectDeps,
  maxBytes: number,
): Promise<RawResponse> {
  const doFetch = deps.fetch ?? fetch;
  const started = Date.now();
  let response: Response;
  try {
    response = await doFetch(url, { ...init, signal: AbortSignal.timeout(deps.timeoutMs ?? 15_000) });
  } catch (err) {
    log.warn({ provider, request_key: requestKey, error: (err as Error).message }, "provider request failed");
    throw new ProviderError(provider, `request failed (${(err as Error).message})`);
  }
  const text = await response.text();
  if (text.length > maxBytes) {
    throw new ProviderError(provider, `response too large (${text.length} bytes, limit ${maxBytes})`);
  }
  // Never log headers (the GitHub token travels in one) or bodies.
  log.info(
    { provider, request_key: requestKey, status: response.status, bytes: text.length, duration_ms: Date.now() - started },
    "provider response",
  );
  return { provider, requestKey, httpStatus: response.status, text };
}

// Split a list into chunks of at most `size` items (providers limit batch sizes).
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
