# Data feasibility check — 17 Dec 2026

Live calls made before planning, to prove the four providers work and that a demo with **known outcomes** is possible.

## Providers

| Provider | Endpoint tested | Auth | Result |
|----------|-----------------|------|--------|
| GitHub | `raw.githubusercontent.com/<owner>/<repo>/<branch>/package.json`; `api.github.com/rate_limit` | none | 200 OK. Unauthenticated REST API limit = **60 req/hour per IP** → use a token (stored as a secret) or raw file URLs |
| OSV | `POST api.osv.dev/v1/querybatch`, `GET api.osv.dev/v1/vulns/{id}` | none | Works. **querybatch returns only IDs**; aliases (CVE), severity and fixed versions need one extra call per vuln → cache vulns by ID |
| CISA KEV | `cisa.gov/.../known_exploited_vulnerabilities.json` | none | Works. ~2 MB, catalog 2026.12.16, **1,850 entries**. One shared download for all orgs |
| FIRST EPSS | `api.first.org/data/v1/epss?cve=...` | none | Works. Returned scores for **72 / 72** CVEs requested (batched in one call) |

## Sample npm versions (results as of 17 Dec 2026)

| Package@version | OSV vulns | KEV-listed | No CVE alias |
|-----------------|-----------|------------|--------------|
| jquery@3.4.1 | 2 | 1 (CVE-2020-11023) | 0 |
| lodash@4.17.15 | 5 | 0 | 0 |
| minimist@1.2.5 | 1 (CRITICAL) | 0 | 0 |
| mongo-express@0.53.0 | 4 | 1 (CVE-2019-10758) | 0 |
| systeminformation@5.3.0 | 12 | 1 (CVE-2021-21315) | 0 |
| vite@6.2.0 | 18 | 2 (CVE-2025-31125, CVE-2026-140097) | 0 |
| next@14.1.0 | 37 | 1 (CVE-2025-29927) | 7 |

Totals: 79 vulns, **7 without a CVE alias** → no KEV/EPSS lookup possible for those; ranking must fall back to severity.

## Findings that affect the design

1. **KEV does match npm**, contrary to the proposal's weak point. At least 7 npm packages are listed, so "exploited first" can be demonstrated with real data.
2. **OSV data keeps changing**: many advisories were modified in 2026. Demo and eval expected results must be pinned to a dated snapshot (the stored raw responses), or written as "contains at least these IDs".
3. **Matching key is the CVE alias**: OSV gives GHSA IDs, while KEV and EPSS use CVE IDs. A vuln with no CVE alias gets no KEV/EPSS data, which is an eval weak case.
4. **Noise**: `next@14.1.0` produces 37 findings, which is too many for a 5-minute demo. Use smaller, curated vulnerable versions.
5. **GitHub rate limit**: 60 req/hour unauthenticated is not enough for daily refreshes at scale, so a read-only token is needed.
