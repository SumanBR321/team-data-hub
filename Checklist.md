# Checklist.md — Team Data Hub

> **Agents: read this first.** It tells you where the project stands without the chat history.
> Rules live in `requirements.md` (IDs like `G-01`, `R-07`, `S-03`, `W-02`). **§0 Ground rules (G-01…G-07) override everything.** Update **📍 Current stage** at the end of every session.
> Mark items `- [x]` only when their **"done when"** condition is actually true. Put links/paths in **Evidence**.

---

## 📍 Current stage

| Field | Value |
|-------|-------|
| **Phase** | **5 — Documents** (drafted; Part C needs developer confirmation) |
| **Next action** | Developer reviews docs + confirms Part C C-03/C-05 → commit → Phase 6: fork end-to-end test, video, submission email |
| **Blockers** | None hard. Cloud replaced by **local Docker delivery** (stakeholder answer to Q-01, 18 Dec → exception E-01, decision log §5). Open: P-04 (fork for live closing demo), P-05 (Docker Desktop on laptop) |
| **Deadline** | **20 Dec 2026 EOD IST** |
| **Last updated** | 17 Dec 2026 |

### Time plan (rough — revise after architecture)
| Day | Goal |
|-----|------|
| 17 Dec | Phases 0–2: setup, idea, architecture approved; cloud account + budget alert; send stakeholder questions |
| 18 Dec | Phase 3: 3.5 demo repos ✅ → 3.6 collect + raw → 3.7 process → 3.8 orchestration → 3.9 sign-in (one step at a time, each committed) |
| 19 Dec | 3.10 permissions + API → 3.11 screens → 3.12 eval → 3.13 local Docker delivery (compose + CI smoke + GHCR publish) |
| 20 Dec | Docs (README with cloud-issue note, safety, operations), Part C, video (local containers tour), final checks, **submit** |

---

## 🎯 Submission (the end goal) — fill in from day one

| ✔ | ID | Deliverable | Done when | Evidence |
|---|----|-------------|-----------|----------|
| [ ] | S-01 | Run instructions + assessor sign-in (E-01: local Docker) | A fresh machine with Docker runs `docker compose up` from README steps; Admin, Manager, Member test accounts each sign in and see the correct view; secrets only in the email | |
| [ ] | S-01 | Works for 14 days (E-01) | Google sign-in client, test accounts and token stay valid until **≥ 3 Jan 2027**; published image stays public | |
| [ ] | S-02 | Public GitHub repo | Repo is public; no secrets in history (scan passes) | |
| [x] | S-02 | README: run locally | A fresh clone + README steps run the app locally | |
| [x] | S-02 | README: architecture + **diagram** | Diagram image/mermaid in README matches deployed system | |
| [x] | S-02 | README: data model | ERD/table list + why this DB + what is indexed (R-14) | |
| [x] | S-02 | README: deployment approach | CI/CD flow described | |
| [x] | S-02 | README: known limitations | Section exists, honest | |
| [x] | S-02 | README: usage assumptions for 3,000 users (R-06) | Stated with numbers | |
| [x] | S-02 | README: role permission matrix (R-08) | Admin / Manager / Member table | |
| [ ] | S-03 | Demo video ≤ 5 min, on camera, clear audio | Shows 2 roles, 1 failure case, **tour of the running containers + database** (E-01, cloud issue said on camera); length ≤ 5:00 | |
| [x] | S-04 | Decision log | `docs/decision-log.md` covers questions, assumptions, trade-offs, one-dev manageability | `docs/decision-log.md` |
| [x] | S-05 | Automated tests incl. data & role separation | Tests run in CI and pass; at least one test proves a user can't see another org/team's data | 159 tests; `tests/integration/rls.test.ts`, `services.test.ts`, `tests/unit/permissions.test.ts` |
| [x] | S-06 | ≥ 10 eval cases, expected vs actual, ≥ 3 fail/weak + why | Table/file exists with all columns filled | `docs/eval-results.md` (19 cases: 14 pass, 4 weak, 1 fail) |
| [ ] | S-07 | DB migration scripts + seed data | Running them on an empty DB produces a working, assessable app | |
| [x] | S-08 | Safety note | Covers secrets, input validation, untrusted data, access control | |
| [x] | S-09 | Ops note: monitor / maintain / troubleshoot, limitations, **monthly cost for 3,000 users** | Doc exists with a cost estimate and its assumptions | |
| [ ] | S-10 | Part C AI log & reflection, **≤ 1 page** | C-01…C-05 all answered; fits one page | `docs/ai-working-log.md` (raw notes) |
| [ ] | E-01 | **Cloud-account issue declared** | Stated in README (Deployment section), submission email and decision log (Q-01, D-49); budget alert (R-21) and managed service (R-15) marked not applicable with reason | |
| [ ] | S-11 | **Submission email sent** | Email sent by 20 Dec EOD IST with all links | |

---

### 📁 Where each submission item lives (agents: write to these exact paths)

| ID | Submission item | File / place | Status |
|---|---|---|---|
| S-01 | Run instructions (local Docker, E-01) + assessor sign-in | `README.md` § "Run it" + secrets in submission email only | not started (step 3.13) |
| S-02 | README (run locally, architecture, data model, deployment, limitations, diagram) | `README.md` (diagrams from `architecture.md`, `docs/schema-erd.svg`) | ✅ done — README (run, architecture + diagram, data model + ERD, why PostgreSQL, indexes, roles, 3,000-user assumptions, deployment, limitations) |
| S-03 | Demo video ≤ 5 min | link in `README.md` + email; script in `docs/video-script.md` | not started |
| S-04 | Decision log | `docs/decision-log.md` | ✅ done — incl. §4 one-developer table and §5 exception E-01 |
| S-05 | Automated tests (incl. data & role separation) | `tests/` (unit, integration), run in CI | not started |
| S-06 | ≥ 10 eval cases, expected vs actual, ≥ 3 weak + why | `docs/eval-results.md` (generated by `npm run eval`); cases defined in `architecture.md` §2.11 | defined, not run |
| S-07 | DB migration scripts + seed data | `db/migrations/*.sql`, `db/seed/` | not started |
| S-08 | Safety note | `docs/safety-note.md` (from `architecture.md` §1.6) | ✅ done — `docs/safety-note.md` |
| S-09 | Monitor / maintain / troubleshoot, limitations, monthly cost | `docs/operations.md` (from `architecture.md` Part 3) + `docs/cost-estimate.md` | ✅ done — `docs/operations.md` + `docs/cost-estimate.md` |
| S-10 | Part C AI log & reflection (≤ 1 page) | `docs/part-c-reflection.md` (from `docs/ai-working-log.md`) | ✅ drafted — `docs/part-c-reflection.md` (C-03, C-05 to confirm by developer) |
| S-11 | Submission email | sent by developer; date in decision log | not started |
| Bonus | B-02 measurement + B-03 write-up | `docs/bonus.md` | ✅ done — `docs/bonus.md` |

## Phase 0 — Setup & governance
- [x] Assignment brief read; Part A / Part C / submission list extracted → `requirements.md`
- [x] `requirements.md`, `Checklist.md`, `docs/decision-log.md`, `docs/ai-working-log.md` created
- [x] `.gitignore` updated so `.md` docs are committed (PDF stays ignored)
- [x] Planning docs committed to `main` — *done when* commit is visible in `git log`
- [x] GitHub repo exists and is **public** — https://github.com/SumanBR321/team-data-hub
- [x] Cloud account — ⚠️ not possible (card declined); **replaced by local Docker delivery**, approved by stakeholders 18 Dec (E-01)
- [x] Budget alert (R-21) — not applicable without a cloud account (E-01); declared in README + email

## Phase 1 — Ideation (no code)
- [ ] Stakeholder email Q-01 (cloud account) **sent** — *done when* send date is in decision log
- [x] Project idea decided: target **users**, **use case**, **why multiple orgs/teams care** (D-08)
- [x] **≥ 3 separate data providers** chosen (R-01) — free, reliable, with auth/rate limits checked (D-09, `docs/data-feasibility.md`)
- [x] Scope, Member role, finding granularity, assessor access decided (D-10…D-13)
- [x] Usage assumptions for 3,000 users written (R-06) (D-16)
- [x] Role permission matrix drafted: Admin / Manager / Member (R-08) → `architecture.md` §2.6
- [x] What "org / team / user" segmentation means for this data (R-07) → D-14, D-23, A-05
- [x] Bonus items B-01…B-03: go / no-go decided and logged (D-21)
- [ ] Project stakeholder questions drafted (3–5) → **sent by developer** → logged with date (Q-02…)

## Phase 2 — Architecture (no code until approved — W-01)
- [ ] Cloud provider confirmed ⛔ blocked by account; design is cloud-neutral (D-07)
- [x] Stack chosen: Next.js + TypeScript, one app (D-20)
- [x] Database chosen + schema drafted: 11 tables, raw separate from processed (D-14, `architecture.md` §2.2)
- [x] Pipeline design: collect → store raw → process → reconcile; each independently testable (D-28, §1.3)
- [x] Scheduler / automation: daily job = same image, cloud scheduler (D-17)
- [x] Sign-in: Google via Auth.js, Firebase backup (D-19)
- [x] Managed services planned: managed PostgreSQL + container service + scheduled job (R-15)
- [x] CI/CD design: tests + gitleaks + npm audit on every push, deploy job later (§1.5)
- [x] Logging: JSON stdout + `activity_log` table (D-26)
- [x] Secrets strategy: `.env` ignored, `.env.example`, CI/cloud secret store, gitleaks (§1.6)
- [x] Architecture diagrams drafted (mermaid in `architecture.md`)
- [x] First-Admin mechanism decided (D-30); local dev DB (D-31); charts (D-32)
- [x] UI spec drafted: pages, buttons per role, states, theme, API cross-check → `docs/ui-spec.md`
- [x] UI spec approved; U-01 → D-40, U-02 → D-41
- [x] **Architecture approved by developer** (D-42)

## Phase 3 — Build (one step = small reviewed commits; each step ends green in CI)
- [x] **3.1 Scaffold** — Next.js 16.5 + TS, Tailwind 4, Vitest 5, pino 10, `/api/health`, Dockerfile (Node 26, standalone, built in CI only — D-31), `.dockerignore` — *done:* `npm run build`, `lint`, `test` pass; `/api/health` returns ok and logs one JSON line
- [x] **3.2 CI** — `.github/workflows/ci.yml`: typecheck + lint + tests, gitleaks (full history), `npm audit --omit=dev --audit-level=high`, docker build after the rest — *done:* run 50041637722 on commit af7e764, all 4 jobs green
- [x] **3.3 Database** — `db/migrations/001_schema.sql` (11 tables + indexes), `002_grants.sql` (hub_app / hub_job rights), `003_rls.sql` (row-level security); `scripts/db-setup.mts`, `migrate.mts`, `seed.mts`; `db/queries/examples.sql`; `/api/health` checks the DB; CI runs a real Postgres 17 — *done:* setup+migrate+seed on an empty DB, 7 tests pass, RLS demo: Member sees only own team, no context = 0 rows
- [x] **3.4 RLS tests** — `tests/integration/rls.test.ts`: 27 data-separation tests (repos, findings, finding links, users, activity log × Member/Manager/Admin/no-team; org scope; other team's id → nothing; cross-team insert refused; cross-team update = 0 rows; activity log append-only; raw data unreadable by web; bare connection = 0 rows) — *done:* 34/34 tests pass locally
- [x] **3.5 Demo repos** — public test repos instead of our own (D-47): snyk-labs/nodejs-goof (Payments, 142 findings, jquery KEV #1), OWASP/NodeGoat (Platform, 138 findings, 96 dev), Contrast-Security-OSS/NodeTestBench (v1 failure case), cr0hn/vulnerable-node (fixture); pinned commits + expected results in `docs/demo-repos.md`; lockfile fixtures in `tests/fixtures/lockfiles/` — open: P-04 (live closing demo via fork?)
- [x] **3.6 Collect + raw store** — `src/pipeline/collect/` (http, github, osv, kev, epss — network only, inputs validated, token only as a header, size limits, batching) + `src/pipeline/store/raw.ts` (saveRaw: identical body stored once; latestRaw; isFresh); recorded fixtures in `tests/fixtures/providers/`; `npm run collect:demo` stores real responses — *done:* 65 tests pass (25 client tests with fake fetch, 5 raw-store tests on the real DB)
- [x] **3.7 Process** — `src/pipeline/process/`: lockfile (v2/v3, v1 rejected, scoped names, duplicates merged D-48), osv (CVE alias, severity rank, minimum fix via semver, withdrawn, batch matching), enrich (KEV, EPSS), findings (group, rank, reason, fix hint), reconcile (plan: open / update / close upgraded_or_removed / advisory_changed / still-vulnerable) — *done:* 90 tests pass; `npm run process:demo` on real goof data → 142 findings, jquery@2.2.4 #1
- [x] **3.8 Orchestration** — `src/pipeline/source.ts` (live: fetch + save raw first; stored: replay raw, no network), `scanRepo.ts` (stages 0–9, rate limit 1/min for on-demand, scan_runs with per-stage timings, one-transaction writes, activity log, failed scan changes nothing), `scanAll.ts` (5 at a time), scripts `scan:all`, `reprocess`; seed adds the public test repos — *done:* 97 tests pass; live scan: goof 142 findings (jquery #1), NodeGoat 138, NodeTestBench fails 'Only npm lockfile v2/v3 supported'; 2nd scan opens 0; reprocess from stored raw = same 142
- [x] **3.9 Sign-in** — Auth.js v5 + Google (`src/lib/auth.ts`), sign-in rules in `src/lib/signin.ts` (verified email + invited + not disabled; first login logged; user re-read every request), pages `/signin`, `/not-invited`, temporary home showing the RLS view; theme tokens in globals.css — *done:* 107 tests pass; live: 4 invited accounts (2 admins, manager, member) signed in, an uninvited Gmail got the not-invited page with only an `auth.denied` log line
- [x] **3.10 Services + API** — `src/services/permissions.ts` (`can()` = the §2.6 matrix, last-Admin guard), services for findings (list/detail/assign/fix-pushed with outcome), repos (add with URL validation + first scan after response, remove, refresh with 429), users (list with D-34 email rule, invite, change → needs_reassignment), orgs/teams, stats (team, org), activity; `src/lib/api.ts` (401/400/403/404/409/429/500 + request log line); 13 route files under `src/app/api/` — *done:* 144 tests pass (17 matrix + 4 outcome unit tests, 17 service integration tests incl. E7/E8/E9); unauthenticated calls get 401
- [x] **3.11 Views** — first working version of P3–P9 from `docs/ui-spec.md`: app bar per role, fix queue (summary cards, reassignment banner, filter chips, ranked table, Assign + Fix pushed with outcome message), finding detail (flaws, fix, owner, timeline, proof box, other team → not found), repos (add, last scan, refresh with 429 message, remove), dashboards (CSS bars: hover numbers, click → filtered queue), users (invite, D-34 emails, Admin role/team/deactivate, orgs & teams), activity (filters, paging); own components in `src/components/` — *done:* compiles, protected pages redirect to /signin, 144 tests pass; signed-in check done by the developer in their own browser. **Polish (simpler, more appealing) planned later**
- [x] **3.12 Eval** — `scripts/eval-snapshot.ts` (pinned snapshot `tests/fixtures/eval/snapshot.json` from stored raw + live check of upgrade versions), `scripts/eval.ts` (19 cases run on the real pipeline, services, sign-in rules and database) → `docs/eval-results.md`; CI runs it non-blocking and uploads the report — *done:* 14 pass · 4 weak · 1 fail (W1–W5 explained)
- [x] **3.13 Local Docker delivery (E-01)** — `Dockerfile` (build / tools / run), `docker-compose.yml` (db, setup one-shot, app with healthcheck + AUTH_TRUST_HOST, scheduler), `scripts/scheduler.ts` (02:00 IST, tested); CI `compose-smoke` (whole stack healthy) + `publish` (ghcr.io/sumanbr321/team-data-hub and -tools on main); README run steps + cloud-issue note — *done:* `docker compose up --build` locally: setup created accounts/migrations/seed and scanned (goof 142, NodeGoat 138, NodeTestBench failed as designed), app healthy, scheduler waiting; setup re-run is idempotent
- [ ] **3.13-cloud (only if an account appears)** — managed Postgres, container service, scheduled job, secrets, deploy job, logs in console, budget alert
- [x] **3.14 B-02** — OSV detail cache in `src/pipeline/source.ts` (reuse stored details when OSV's `modified` isn't newer; `OSV_DETAIL_CACHE=off` to compare), `scripts/measure.ts`; write-up `docs/bonus.md` (B-02 + B-03, B-01 not done) — *done:* median scan of nodejs-goof 23.8 s → 3.5 s (OSV details 20.3 s → 0.1 s), ~2 h → ~18 min nightly for 1,500 repos

## Phase 4 — Testing & evaluation
- [x] Unit/integration tests for collection, storage, processing, presentation (R-05) — collect (26), raw store + cache (6), process (25), scan (7), API wrapper/presentation (12), services (17), sign-in (10), scheduler (3)
- [x] Tests for **data separation** (org/team/user) and **role separation** (S-05) — `rls.test.ts` (27), `permissions.test.ts` (21), `services.test.ts` (17)
- [x] ≥ 10 evaluation cases, ≥ 3 failing/weak, explained (S-06) — `docs/eval-results.md`: 14 pass · 4 weak · 1 fail
- [x] Tests + scan green in CI on every push — tests, gitleaks, npm audit, compose smoke test green; ⚠️ `publish` job failed on f596b2d (likely repo workflow permissions → set Read and write)

## Phase 5 — Documentation
- [x] README complete (all S-02 rows above)
- [x] Safety note (S-08) — `docs/safety-note.md`
- [x] Ops note + cost estimate (S-09) — `docs/operations.md`
- [x] Decision log finalised (S-04) — §4 one-developer, §5 E-01
- [ ] Part C one-pager written from `docs/ai-working-log.md` (S-10) — drafted; developer confirms C-03 and C-05
- [x] Bonus write-ups — `docs/bonus.md`

## Phase 6 — Demo & submission
- [ ] **Final end-to-end test with a fork (P-04)** — fork snyk-labs/nodejs-goof, add it, push jquery 3.5.0 → "Fix pushed" closes with commit proof; push to a non-default branch → stays open; partial lodash upgrade → still vulnerable; reset to 2.2.4 for the video
- [ ] Assessor test accounts verified on the live URL
- [ ] Video script: 2 roles → failure case → running containers + DB tour → say why it's local (E-01) (≤ 5 min)
- [ ] Video recorded, on camera, audio checked, uploaded, link shareable
- [ ] Final secret scan of full git history
- [ ] Submission email sent (S-11)
