import type { Tx } from "@/lib/db";
import { sha256, type Provider, type RawResponse } from "../collect/http";

// Raw storage (R-02): every provider response is saved here BEFORE anything parses it (D-28).
// Only the pipeline account can use this table — the web app account has no access at all (002_grants.sql).

export type StoredRaw = {
  id: number;
  provider: Provider;
  requestKey: string;
  httpStatus: number;
  body: unknown;
  bodySha256: string;
  fetchedAt: Date;
};

// Saves one response. If the exact same body was already stored for the same request
// (same SHA-256 fingerprint), no new row is added — only its fetched_at moves to now.
// So an unchanged lockfile or KEV catalogue fetched every day costs no extra storage.
export async function saveRaw(tx: Tx, raw: RawResponse, scanRunId: number | null): Promise<number> {
  let body: unknown;
  try {
    body = JSON.parse(raw.text);
  } catch {
    body = { text: raw.text.slice(0, 10_000) }; // non-JSON answers (a bare commit id, an error page)
  }
  const { rows } = await tx.query(
    `INSERT INTO raw_responses (provider, request_key, http_status, body, body_sha256, scan_run_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (provider, request_key, body_sha256)
       DO UPDATE SET fetched_at = now(), scan_run_id = COALESCE(EXCLUDED.scan_run_id, raw_responses.scan_run_id)
     RETURNING id`,
    [raw.provider, raw.requestKey, raw.httpStatus, JSON.stringify(body), sha256(raw.text), scanRunId],
  );
  return Number(rows[0].id);
}

// The most recently fetched response for a request, or null if we never fetched it.
export async function latestRaw(tx: Tx, provider: Provider, requestKey: string): Promise<StoredRaw | null> {
  const { rows } = await tx.query(
    `SELECT id, provider, request_key, http_status, body, body_sha256, fetched_at
     FROM raw_responses WHERE provider = $1 AND request_key = $2
     ORDER BY fetched_at DESC LIMIT 1`,
    [provider, requestKey],
  );
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    id: Number(r.id),
    provider: r.provider,
    requestKey: r.request_key,
    httpStatus: r.http_status,
    body: r.body,
    bodySha256: r.body_sha256,
    fetchedAt: r.fetched_at,
  };
}

// True if a stored response is younger than maxAgeHours (e.g. "KEV at most once a day").
export function isFresh(raw: StoredRaw | null, maxAgeHours: number, now: Date = new Date()): boolean {
  return raw !== null && now.getTime() - raw.fetchedAt.getTime() < maxAgeHours * 3_600_000;
}
