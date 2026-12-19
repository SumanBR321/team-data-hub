# Bonus items (D-21)

| Bonus | Status |
|---|---|
| B-01 Infrastructure as code | **Not done** — no cloud account (exception E-01). `docker-compose.yml` is the infrastructure definition for the local delivery. |
| B-02 Measurement of cost or response time + one improvement | **Done** — below |
| B-03 Something not asked for that makes the hub more useful | **Done** — below |

## B-02 — Scan time, measured, and one improvement

**What was measured:** the time of one full scan of a real public repo (`snyk-labs/nodejs-goof`: 980 package versions, 142 findings, 236 flaws), live against GitHub, OSV, CISA KEV and FIRST EPSS, on the developer's laptop. Every scan records its per-stage times in `scan_runs.timings_ms` (architecture.md §3.1), so this is the same data an operator would look at.

**Where the time went (before):** `osv_details` — asking OSV for the details of each of the ~236 flaws one by one — took **20 of the 24 seconds**. The other stages (GitHub, OSV batch, KEV, EPSS, database writes) together took about 3.5 s.

**The improvement:** OSV's batch answer already says when each flaw was last changed (`modified`). The scanner now reuses the flaw details it stored last time when they are not older than that, and asks OSV only for new or changed flaws (`src/pipeline/source.ts`; `OSV_DETAIL_CACHE=off` turns it off for comparison). The details still come from our own raw storage, so "raw first" and reprocessing are unchanged.

**Result** (`npm run measure`, 3 live scans per mode, 19 Dec 2026):

| | Median total scan | Median OSV-details stage |
|---|---|---|
| Cache off (before) | **23.8 s** | 20.3 s |
| Cache on (after) | **3.5 s** | 0.1 s |

That is **~6.8× faster** per daily re-scan of an unchanged repo. Across the last 7 days of successful daily scans (mostly before the change): p50 22.4 s, p95 28.0 s.

**What it means for 3,000 users (D-16: ~1,500 repos, 5 scanned at a time):** the nightly job drops from roughly 1,500 × 24 s ÷ 5 ≈ **2 hours** to about 1,500 × 3.5 s ÷ 5 ≈ **18 minutes**, and makes ~236 fewer OSV calls per repo per night. Less job time also means less container time in the cost estimate (`docs/cost-estimate.md`). A "Fix pushed" re-check — which a person waits for — now answers in a few seconds instead of ~25.

**Limits of the measurement:** one repo, one laptop, one evening; the first scan of a repo (or after OSV changes many flaws) still pays the full cost. The cache is only as fresh as OSV's `modified` field — if OSV changed a flaw without updating it, we'd keep the older copy until it does.

## B-03 — Added because it makes the hub genuinely more useful

The brief asks for data presented usefully; it doesn't ask for any of the following. We added them because a vulnerability list that people don't trust or can't act on gets ignored.

1. **"Why it ranks here" on every finding** — e.g. *"Actively exploited (CISA KEV since 2025-01-23) · 99% chance of exploitation (EPSS) · MODERATE · 4 flaws"*. The reason is built from exactly the values that decide the order, so it can never disagree with the rank. **Why:** a Manager can defend the order to their team in one sentence instead of trusting a black box.
2. **A finding closes only when the code proves it** — closing needs a successful scan of the default branch where the vulnerable version is gone, and the closing commit id is stored and shown. There is no manual close (D-24, D-38). "Fix pushed" answers *closed*, *still vulnerable — needs ≥ X*, *not merged yet*, or *scan failed*. **Why:** "done" means done; nobody can close a finding by mistake or to make a dashboard look good.
3. **"Upgrade to ≥ X" fix hint** — the smallest version that fixes *all* of a library's flaws, or "No fixed version published". **Why:** the Member who owns the fix knows exactly what to change.
4. **"dev" badge and "Hide dev" filter** (D-37) — **Why:** development-only tools never reach users; teams can focus on what ships (and evaluation case W2 shows why this matters).
