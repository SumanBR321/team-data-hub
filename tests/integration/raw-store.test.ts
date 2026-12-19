import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { asSystem } from "@/lib/db";
import type { RawResponse } from "@/pipeline/collect/http";
import { liveSource } from "@/pipeline/source";
import { isFresh, latestRaw, saveRaw } from "@/pipeline/store/raw";

// Raw storage (R-02, D-28) against the real database, as the pipeline account.
const KEY = "test:raw-store";

describe.skipIf(!process.env.DATABASE_URL_JOB)("raw storage", () => {
  afterAll(async () => {
    const owner = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER });
    await owner.connect();
    await owner.query("DELETE FROM raw_responses WHERE request_key = $1", [KEY]);
    await owner.end();
  });

  const raw = (text: string): RawResponse => ({ provider: "osv", requestKey: KEY, httpStatus: 200, text });
  const count = () =>
    asSystem("test", async (tx) => (await tx.query("SELECT count(*)::int AS n FROM raw_responses WHERE request_key = $1", [KEY])).rows[0].n);

  it("stores a response exactly once even if fetched twice", async () => {
    const first = await asSystem("test", (tx) => saveRaw(tx, raw('{"a":1}'), null));
    const second = await asSystem("test", (tx) => saveRaw(tx, raw('{"a":1}'), null));
    expect(second).toBe(first);
    expect(await count()).toBe(1);
  });

  it("stores a changed response as a new row, and latestRaw returns the newest", async () => {
    await asSystem("test", (tx) => saveRaw(tx, raw('{"a":2}'), null));
    expect(await count()).toBe(2);
    const latest = await asSystem("test", (tx) => latestRaw(tx, "osv", KEY));
    expect(latest?.body).toEqual({ a: 2 });
    expect(latest?.bodySha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("keeps non-JSON answers (e.g. a bare commit id) as text", async () => {
    await asSystem("test", (tx) => saveRaw(tx, raw("add14ba59e98240d9e00a235dd7d42cd61ae9912"), null));
    const latest = await asSystem("test", (tx) => latestRaw(tx, "osv", KEY));
    expect(latest?.body).toEqual({ text: "add14ba59e98240d9e00a235dd7d42cd61ae9912" });
  });

  it("returns null for something never fetched", async () => {
    expect(await asSystem("test", (tx) => latestRaw(tx, "kev", "never:fetched"))).toBeNull();
  });

  it("isFresh says whether a stored answer is younger than N hours", () => {
    const stored = { id: 1, provider: "kev" as const, requestKey: "k", httpStatus: 200, body: {}, bodySha256: "", fetchedAt: new Date("2026-12-19T00:00:00Z") };
    expect(isFresh(stored, 24, new Date("2026-12-19T23:00:00Z"))).toBe(true);
    expect(isFresh(stored, 24, new Date("2026-12-20T01:00:00Z"))).toBe(false);
    expect(isFresh(null, 24)).toBe(false);
  });
});

// B-02: the OSV detail cache reuses stored details when OSV says the flaw hasn't changed since.

describe.skipIf(!process.env.DATABASE_URL_JOB)("OSV detail cache (B-02)", () => {
  const ID = "TEST-CACHE-0001";
  afterAll(async () => {
    const owner = new pg.Client({ connectionString: process.env.DATABASE_URL_OWNER });
    await owner.connect();
    await owner.query("DELETE FROM raw_responses WHERE request_key = $1", [`osv:vuln:${ID}`]);
    await owner.end();
  });

  it("answers from storage when the stored copy is not older than OSV's modified time", async () => {
    const stored = { id: ID, modified: "2026-12-01T00:00:00Z", summary: "stored copy" };
    await asSystem("test", (tx) => saveRaw(tx, { provider: "osv", requestKey: `osv:vuln:${ID}`, httpStatus: 200, text: JSON.stringify(stored) }, null));
    const answer = await liveSource(0).vuln(ID, "2026-11-30T00:00:00Z"); // OSV says: last changed before our copy
    expect(JSON.parse(answer.text)).toEqual(stored); // no network call needed (this id doesn't exist at OSV)
  });
});
