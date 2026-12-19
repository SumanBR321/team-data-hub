import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fetchEpss } from "@/pipeline/collect/epss";
import { InvalidRepoUrl, fetchLatestCommit, fetchLockfile, parseRepoUrl } from "@/pipeline/collect/github";
import { ProviderError } from "@/pipeline/collect/http";
import { fetchKevCatalog } from "@/pipeline/collect/kev";
import { fetchVuln, queryBatch } from "@/pipeline/collect/osv";

// Provider clients tested with RECORDED real responses (tests/fixtures/providers, 19 Dec 2026)
// and a fake fetch — no network (R-05: collection is testable on its own).

const fixture = (name: string) => readFileSync(`tests/fixtures/providers/${name}`, "utf8");

type Call = { url: string; init?: RequestInit };
function fakeFetch(reply: (url: string) => { status?: number; text: string } | Error) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const r = reply(String(url));
    if (r instanceof Error) throw r;
    return new Response(r.text, { status: r.status ?? 200 });
  }) as typeof fetch;
  return { fn, calls };
}
const header = (c: Call, name: string) => new Headers(c.init?.headers).get(name);

describe("parseRepoUrl — the only accepted repo input (SSRF defence)", () => {
  it.each([
    ["https://github.com/snyk-labs/nodejs-goof", "snyk-labs", "nodejs-goof"],
    ["https://github.com/OWASP/NodeGoat/", "OWASP", "NodeGoat"],
    ["https://github.com/cr0hn/vulnerable-node.git", "cr0hn", "vulnerable-node"],
  ])("accepts %s", (input, owner, name) => {
    expect(parseRepoUrl(input)).toEqual({ owner, name });
  });

  it.each([
    "https://evil.com/snyk-labs/nodejs-goof",
    "http://github.com/snyk-labs/nodejs-goof",
    "https://github.com/snyk-labs",
    "https://github.com/a/b/../../c",
    "https://github.com/a/..",
    "https://github.com/a/b?x=1",
    "github.com/a/b",
    "https://github.com.evil.com/a/b",
  ])("rejects %s", (input) => {
    expect(() => parseRepoUrl(input)).toThrow(InvalidRepoUrl);
  });
});

describe("GitHub client", () => {
  const repo = { owner: "snyk-labs", name: "nodejs-goof" };
  const sha = "add14ba59e98240d9e00a235dd7d42cd61ae9912";

  it("asks for the default branch's commit id and sends the token only as a header", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: sha }));
    const raw = await fetchLatestCommit(repo, { fetch: fn, githubToken: "test-token" });
    expect(raw).toEqual({ provider: "github", requestKey: "github:commit:snyk-labs/nodejs-goof@HEAD", httpStatus: 200, text: sha });
    expect(calls[0].url).toBe("https://api.github.com/repos/snyk-labs/nodejs-goof/commits/HEAD");
    expect(header(calls[0], "authorization")).toBe("Bearer test-token");
    expect(header(calls[0], "accept")).toBe("application/vnd.github.sha");
  });

  it("works without a token (no Authorization header at all)", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: sha }));
    await fetchLatestCommit(repo, { fetch: fn, githubToken: "" });
    expect(header(calls[0], "authorization")).toBeNull();
  });

  it("returns a 404 as a normal answer (missing or private repo) for the caller to report", async () => {
    const { fn } = fakeFetch(() => ({ status: 404, text: '{"message":"Not Found"}' }));
    expect((await fetchLatestCommit(repo, { fetch: fn, githubToken: "" })).httpStatus).toBe(404);
  });

  it("fetches package-lock.json at that exact commit", async () => {
    const lock = readFileSync("tests/fixtures/lockfiles/vulnerable-node.v3.json", "utf8");
    const { fn, calls } = fakeFetch(() => ({ text: lock }));
    const raw = await fetchLockfile(repo, sha, { fetch: fn });
    expect(calls[0].url).toBe(`https://raw.githubusercontent.com/snyk-labs/nodejs-goof/${sha}/package-lock.json`);
    expect(raw.requestKey).toBe(`github:lockfile:snyk-labs/nodejs-goof@${sha}`);
    expect(raw.text).toBe(lock);
  });

  it("refuses a lockfile over 20 MB", async () => {
    const { fn } = fakeFetch(() => ({ text: "x".repeat(20 * 1024 * 1024 + 1) }));
    await expect(fetchLockfile(repo, sha, { fetch: fn })).rejects.toThrow(/too large/);
  });

  it("refuses a malformed commit id before any request", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: "" }));
    await expect(fetchLockfile(repo, "main", { fetch: fn })).rejects.toThrow(ProviderError);
    expect(calls).toHaveLength(0);
  });
});

describe("OSV client", () => {
  it("sends one batch query and keys it by its content", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: fixture("osv-querybatch.json") }));
    const [raw] = await queryBatch(
      [{ name: "jquery", version: "2.2.4" }, { name: "minimist", version: "1.2.5" }, { name: "left-pad", version: "1.3.0" }],
      { fetch: fn },
    );
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init?.body)).queries[0]).toEqual({ package: { name: "jquery", ecosystem: "npm" }, version: "2.2.4" });
    expect(raw.requestKey).toMatch(/^osv:querybatch:[0-9a-f]{64}$/);
    const answer = JSON.parse(raw.text);
    expect(answer.results[0].vulns.length).toBeGreaterThan(0); // jquery 2.2.4 is vulnerable
    expect(answer.results[2]).toEqual({}); // left-pad 1.3.0 has no known flaws
  });

  it("splits 1,000 packages into two batches (900 + 100)", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: '{"results":[]}' }));
    const pkgs = Array.from({ length: 1000 }, (_, i) => ({ name: `p${i}`, version: "1.0.0" }));
    expect(await queryBatch(pkgs, { fetch: fn })).toHaveLength(2);
    expect(JSON.parse(String(calls[1].init?.body)).queries).toHaveLength(100);
  });

  it("fetches one flaw's details", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: fixture("osv-vuln-GHSA-jpcq-cgw6-v4j6.json") }));
    const raw = await fetchVuln("GHSA-jpcq-cgw6-v4j6", { fetch: fn });
    expect(calls[0].url).toBe("https://api.osv.dev/v1/vulns/GHSA-jpcq-cgw6-v4j6");
    expect(JSON.parse(raw.text).aliases).toContain("CVE-2020-11023");
  });

  it("refuses an id that could change the URL", async () => {
    await expect(fetchVuln("../../admin", { fetch: fakeFetch(() => ({ text: "" })).fn })).rejects.toThrow(ProviderError);
  });
});

describe("CISA KEV client", () => {
  it("downloads the catalogue", async () => {
    const { fn } = fakeFetch(() => ({ text: fixture("kev-subset.json") }));
    const raw = await fetchKevCatalog({ fetch: fn });
    expect(raw.requestKey).toBe("kev:catalog");
    const ids = JSON.parse(raw.text).vulnerabilities.map((v: { cveID: string }) => v.cveID);
    expect(ids).toContain("CVE-2020-11023");
  });

  it("turns a network failure into a ProviderError (a scan will then fail without closing anything)", async () => {
    const { fn } = fakeFetch(() => new Error("connection reset"));
    await expect(fetchKevCatalog({ fetch: fn })).rejects.toThrow(/kev: request failed/);
  });
});

describe("FIRST EPSS client", () => {
  it("asks for valid CVE ids only, de-duplicated and sorted", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: fixture("epss.json") }));
    const [raw] = await fetchEpss(["CVE-2021-44906", "CVE-2020-11023", "CVE-2020-11023", "GHSA-xxxx", "drop table"], { fetch: fn });
    expect(calls[0].url).toBe("https://api.first.org/data/v1/epss?cve=CVE-2020-11023,CVE-2021-44906");
    expect(JSON.parse(raw.text).data.map((d: { cve: string }) => d.cve).sort()).toEqual(["CVE-2020-11023", "CVE-2021-44906"]);
  });

  it("splits 200 CVEs into batches of 80", async () => {
    const { fn } = fakeFetch(() => ({ text: '{"data":[]}' }));
    const cves = Array.from({ length: 200 }, (_, i) => `CVE-2024-${String(10000 + i)}`);
    expect(await fetchEpss(cves, { fetch: fn })).toHaveLength(3);
  });

  it("sends nothing when there are no CVEs", async () => {
    const { fn, calls } = fakeFetch(() => ({ text: "" }));
    expect(await fetchEpss([], { fetch: fn })).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});
