# Demo repos (Checklist 3.5)

**Decision D-47:** we scan **existing public repos that the security community uses for exactly this kind of testing**, instead of creating our own vulnerable repos. They are recognisable to assessors, realistic in size, and cost no setup.

Each repo is **pinned to a commit** (below). Copies of their lockfiles at those commits are stored in `tests/fixtures/lockfiles/` under non-standard names (`*.v2.json`, `*.v3.json`, `*.v1.json`) so GitHub doesn't raise vulnerability alerts on *this* repo, and so tests never depend on the internet.

| Repo | Who maintains it | Team in seed data | Why we use it |
|---|---|---|---|
| [snyk-labs/nodejs-goof](https://github.com/snyk-labs/nodejs-goof) | Snyk (security vendor) — deliberately vulnerable demo app | **Payments** | 142 findings incl. one **actively exploited** (jquery) — the ranked fix queue story |
| [OWASP/NodeGoat](https://github.com/OWASP/NodeGoat) | OWASP — security training app | **Platform** | 138 findings, **96 of them dev-only** — the "dev" badge / "hide dev" story (D-37, W2) |
| [Contrast-Security-OSS/NodeTestBench](https://github.com/Contrast-Security-OSS/NodeTestBench) | Contrast Security — archived test app | Platform | **Old lockfile v1** → "Only npm lockfile v2/v3 supported" — the failure case (E5). Archived, so it never changes |
| [cr0hn/vulnerable-node](https://github.com/cr0hn/vulnerable-node) | Community vulnerable app | (fixture only) | Small lockfile **v3** (124 packages, 7 findings) for fast parser tests |

## Pinned commits (17–18 Dec 2026)

| Repo | Commit | Fixture |
|---|---|---|
| snyk-labs/nodejs-goof | `add14ba59e98240d9e00a235dd7d42cd61ae9912` | `nodejs-goof.v2.json` |
| OWASP/NodeGoat | `c5cb68a7084e4ae7dcc60e6a98768720a81841e8` | `nodegoat.v2.json` |
| cr0hn/vulnerable-node | `d68f2a3c9277ece2c2feb9976052033bdecd7fbe` | `vulnerable-node.v3.json` |
| Contrast-Security-OSS/NodeTestBench | `1992935ea61dafa717cdfef1fec38882703cc69a` | `nodetestbench.v1.json` |

## Expected results at those commits (live OSV + CISA KEV + FIRST EPSS, 18 Dec 2026)

### snyk-labs/nodejs-goof — 980 distinct package versions → **142 findings** (45 dev), 236 flaws, 22 flaws without a CVE

> Computed by our own pipeline (step 3.7, `npm run process:demo`). An earlier quick count said 148 / 51 dev: it counted a version installed as both runtime and dev twice. Merging those (D-48) gives 142.
Expected top of the ranked queue:

| # | Finding | Why |
|---|---|---|
| 1 | **jquery@2.2.4** (4 flaws) | **Actively exploited: CVE-2020-11023** (EPSS 99.2%) |
| 2–4 | y18n@3.2.1 / y18n@4.0.0 | EPSS 69.6%, HIGH |
| 5 | st@0.2.4 | EPSS 34.0%, HIGH |
| 6–7 | ejs@0.8.8, ejs@1.0.0 | EPSS 32.8%, CRITICAL |
| 8 | mongoose@4.2.4 (15 flaws) | EPSS 31.3%, CRITICAL |

Also present: lodash 4.17.4 (9 flaws), 4.17.10 (8), 4.17.15 **dev** (5), 4.17.21 (2 — even the newest lodash has open flaws → "No fixed version published"); minimist 1.2.5 (1 flaw).

### OWASP/NodeGoat — 1,091 distinct package versions → **138 findings** (**96 dev**), 222 flaws, 18 without a CVE, **no** actively exploited flaws
Top: y18n@3.2.1 (EPSS 69.6%), decode-uri-component@0.2.0 (22.7%), then several **dev-only** lodash versions (20.6%, CRITICAL).

### Contrast-Security-OSS/NodeTestBench — `lockfileVersion: 1`
Expected: scan **fails** with "Only npm lockfile v2/v3 supported"; nothing is closed.

> Counts drift as OSV publishes new advisories (weak case W5) and if a repo's maintainers update it. Tests use the pinned fixtures; the evaluation checks specific IDs, not only totals.

## Found while preparing this data

- **The same package@version can appear twice** in one lockfile — once as a runtime dependency and once as dev-only (e.g. `y18n@3.2.1` in both repos). Rule for the parser (step 3.7): merge them into one dependency; it is **dev only if every copy is dev** (D-48).
- Unauthenticated GitHub API calls ran out (60/hour) while preparing this data — real evidence for the read-only `GITHUB_TOKEN` (D-09). Lockfiles are fetched from `raw.githubusercontent.com` and commit ids with `git ls-remote`, which don't use that quota.

## Showing a fix closing a finding (E4, E13, E14) — open decision P-04

We can't push commits to repos we don't own. Two ways to show "upgrade → Fix pushed → closed with proof":

- **(a) Automated test only:** a fixture pair — goof's lockfile, and a copy with jquery changed to 3.5.0 — proves the closing rule in CI. No live demo.
- **(b) Plus a fork for the video:** one click **Fork** of `snyk-labs/nodejs-goof` on GitHub gives a copy you control; upgrading jquery there and pressing "Fix pushed" shows it live.
