# Operations note (S-09)

How one developer would monitor, maintain and troubleshoot Team Data Hub, its main limitations, and the monthly cloud cost for 3,000 users.

The submission runs locally with Docker (exception E-01); each item says what to use **locally** and **in a cloud**.

## 1. Monitoring — how I know it's healthy

| Signal | Where | Alert |
|---|---|---|
| App up + database reachable | `GET /api/health` → `{"status":"ok","database":"up"}` (503 if the database is down). Compose healthcheck uses it | Cloud: uptime check → email |
| Nightly scan ran | `scan_runs` table; `scan.succeeded` / `scan.failed` log lines | Alert if > 10% of daily scans fail or no `scan.succeeded` in 26 h |
| Errors | JSON log lines with `"level":50`; every 500 answer carries a `ref` id that matches its log line | Error count > N per 15 min |
| Speed (B-02) | `scan_runs.timings_ms` per stage; request `duration_ms` in logs | Weekly look at p50/p95 (query below) |
| Security | CI: gitleaks + npm audit on every push | Red build → GitHub email |
| Misuse | `permission.denied`, `scan.rate_limited` in the activity log and logs | Spike → look at who |
| Cost (cloud) | Budget alert at 50/90/100% | — |

```sql
-- Scans in the last 24 h by result
SELECT status, count(*) FROM scan_runs WHERE started_at > now() - interval '24 hours' GROUP BY status;

-- p50 / p95 scan time, last 7 days
SELECT percentile_cont(0.5)  WITHIN GROUP (ORDER BY t) / 1000 AS p50_s,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY t) / 1000 AS p95_s
FROM (SELECT (SELECT sum(value::int) FROM jsonb_each_text(timings_ms)) AS t
      FROM scan_runs WHERE status = 'succeeded' AND started_at > now() - interval '7 days') s;
```

Logs: locally `docker compose logs -f app scheduler`; in a cloud the same stdout lines appear in the console (Azure Log Analytics / GCP Logs Explorer / CloudWatch).

## 2. Maintenance — routine work (~1 hour a week)

| Task | How often | How |
|---|---|---|
| Update the hub's own dependencies | Weekly | Update, push; CI must be green (tests, audit, smoke test) |
| Schema change | When needed | New numbered file in `db/migrations/`; never edit an applied one; `npm run db:migrate` (compose `setup` runs it) |
| Provider format changes (OSV/KEV/EPSS) | When scans start failing | Raw answers are stored → fix the parser → `npm run reprocess -- <repoId>` (no re-fetch) → add a test |
| Re-check evaluation drift | Monthly | `npm run eval -- --live`; refresh the snapshot with `npm run eval:snapshot` if needed |
| Prune old raw data | Monthly | Delete `raw_responses` older than 90 days except the latest per key (manual in v1) |
| Rotate secrets | Every 90 days, after the review window, or on a leak | New Google client secret / `AUTH_SECRET` / GitHub token in `.env` or the secret store; restart |
| Backups | Daily (cloud: automatic) | Managed PostgreSQL point-in-time restore; locally `docker compose exec db pg_dump` |

## 3. Troubleshooting runbook

| Symptom | Look first | Likely cause → fix |
|---|---|---|
| Site down / 500s | `/api/health`; error logs by `ref` id | Database down or wrong URL → check `db` container / connection string; restart `app` |
| A team's findings look stale | `scan_runs` for that repo (status, `error`) | Nightly scan failed: provider down → rerun `scan:all` later; repo changed → see error |
| Scans fail with GitHub 403/429 | log lines with `provider:"github"` and status | Rate limit (60/h without token) → set `GITHUB_TOKEN`; lower concurrency |
| A fix didn't close its finding | Finding page timeline; last scan's `commit_sha` | Fix not merged to the default branch ("not merged"), lockfile not regenerated, or partial upgrade ("still vulnerable") |
| "Fix pushed" is slow | `timings_ms.osv_details` | Cache cold (first scan, many changed flaws) — expected once |
| User sees nothing / "not invited" | `users` row: email, role, team, status | Not invited, wrong team or deactivated → fix in the Users page |
| Someone did something unexpected | Activity log (who, what, when) | Change role / deactivate; history stays |
| Scan says "Only npm lockfile v2/v3 supported" or "No package-lock.json" | The repo itself | Unsupported repo (by design, W4); tell the team it isn't covered |

## 4. Main limitations

1. Matches versions, not code: unreachable flaws still rank (W3); dev-only libraries rank like runtime ones (W2).
2. npm `package-lock.json` v2/v3 on public GitHub repos only; everything else is unsupported, and no findings ≠ safe (W4).
3. Flaws without a CVE id get no KEV/EPSS signal (W1).
4. One team per user; no "accepted risk" status.
5. Scans run on schedule, on manual refresh and on "Fix pushed" — not on every push to the scanned repos.
6. Results drift as OSV adds advisories (W5) — by design, but evaluation numbers are pinned to a snapshot.
7. Delivered locally (E-01): one machine, no managed services, no automatic backups or HTTPS until deployed to a cloud.
8. Raw-data pruning is manual.

## 5. Monthly cloud cost for 3,000 users

Full calculation with official price sources (Azure Retail Prices API, GCP and AWS pricing pages, fetched 17 Dec 2026): `docs/cost-estimate.md`.

| Cloud | Estimate | Biggest item |
|---|---|---|
| GCP (Cloud Run + Cloud SQL db-f1-micro) | **≈ $14 / month** | the database (~$9) |
| Azure (Container Apps + PostgreSQL Flexible B1MS) | **≈ $26 / month** (upper bound, no free grant) | the database (~$16) |
| AWS | incomplete — RDS price not verifiable from the page | — |

About **$0.005–0.009 per user per month.** The database is the fixed cost; the app is mostly idle. The B-02 cache (measured 23.8 s → 3.5 s per scan) cuts the nightly job from ~2 h to ~18 min for 1,500 repos, which lowers the container-time part further. Running locally (this submission) costs nothing.
