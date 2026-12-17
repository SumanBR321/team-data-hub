# Checklist.md — Team Data Hub

> **Agents: read this first.** It tells you where the project stands without the chat history.
> Rules live in `requirements.md` (IDs like `G-01`, `R-07`, `S-03`, `W-02`). **§0 Ground rules (G-01…G-07) override everything.** Update **📍 Current stage** at the end of every session.
> Mark items `- [x]` only when their **"done when"** condition is actually true. Put links/paths in **Evidence**.

---

## 📍 Current stage

| Field | Value |
|-------|-------|
| **Phase** | **2 — Architecture** (`architecture.md` drafted, awaiting developer approval; decisions D-07…D-29) |
| **Next action** | Developer: decide P-01 (first Admin), approve `architecture.md` → start Phase 3.1. In parallel: send Q-01 email, fix cloud account, create Google OAuth client |
| **Blockers** | ⛔ **Cloud account: card declined on GCP and Azure.** Cut-off **19 Dec morning** (A-03). Email Q-01 to stakeholders. Build stays cloud-neutral meanwhile (D-07) |
| **Deadline** | **20 Dec 2026 EOD IST** |
| **Last updated** | 17 Dec 2026 |

### Time plan (rough — revise after architecture)
| Day | Goal |
|-----|------|
| 17 Dec | Phases 0–2: setup, idea, architecture approved; cloud account + budget alert; send stakeholder questions |
| 18 Dec | Phase 3: skeleton deployed end-to-end via CI/CD (auth + DB + 1 provider), then remaining providers |
| 19 Dec | Phase 3–4: roles/segmentation, views, tests, eval cases; bonus items only if ahead |
| 20 Dec | Phase 5–6: docs, README diagram, Part C, video, final checks, **submit** |

---

## 🎯 Submission (the end goal) — fill in from day one

| ✔ | ID | Deliverable | Done when | Evidence |
|---|----|-------------|-----------|----------|
| [ ] | S-01 | Live app link + assessor sign-in instructions | URL works from an incognito window; Admin, Manager, Member test accounts (or instructions) each verified to log in and see the correct view | |
| [ ] | S-01 | App kept live 14 days | Calendar reminder set until **≥ 3 Jan 2027**; budget alert won't shut it down | |
| [ ] | S-02 | Public GitHub repo | Repo is public; no secrets in history (scan passes) | |
| [ ] | S-02 | README: run locally | A fresh clone + README steps run the app locally | |
| [ ] | S-02 | README: architecture + **diagram** | Diagram image/mermaid in README matches deployed system | |
| [ ] | S-02 | README: data model | ERD/table list + why this DB + what is indexed (R-14) | |
| [ ] | S-02 | README: deployment approach | CI/CD flow described | |
| [ ] | S-02 | README: known limitations | Section exists, honest | |
| [ ] | S-02 | README: usage assumptions for 3,000 users (R-06) | Stated with numbers | |
| [ ] | S-02 | README: role permission matrix (R-08) | Admin / Manager / Member table | |
| [ ] | S-03 | Demo video ≤ 5 min, on camera, clear audio | Shows 2 roles, 1 failure case, cloud resources tour, DB tour; length ≤ 5:00 | |
| [ ] | S-04 | Decision log | `docs/decision-log.md` covers questions, assumptions, trade-offs, one-dev manageability | `docs/decision-log.md` |
| [ ] | S-05 | Automated tests incl. data & role separation | Tests run in CI and pass; at least one test proves a user can't see another org/team's data | |
| [ ] | S-06 | ≥ 10 eval cases, expected vs actual, ≥ 3 fail/weak + why | Table/file exists with all columns filled | |
| [ ] | S-07 | DB migration scripts + seed data | Running them on an empty DB produces a working, assessable app | |
| [ ] | S-08 | Safety note | Covers secrets, input validation, untrusted data, access control | |
| [ ] | S-09 | Ops note: monitor / maintain / troubleshoot, limitations, **monthly cost for 3,000 users** | Doc exists with a cost estimate and its assumptions | |
| [ ] | S-10 | Part C AI log & reflection, **≤ 1 page** | C-01…C-05 all answered; fits one page | `docs/ai-working-log.md` (raw notes) |
| [ ] | R-21 | Budget alert screenshot | Screenshot saved for the video/docs | |
| [ ] | S-11 | **Submission email sent** | Email sent by 20 Dec EOD IST with all links | |

---

## Phase 0 — Setup & governance
- [x] Assignment brief read; Part A / Part C / submission list extracted → `requirements.md`
- [x] `requirements.md`, `Checklist.md`, `docs/decision-log.md`, `docs/ai-working-log.md` created
- [x] `.gitignore` updated so `.md` docs are committed (PDF stays ignored)
- [x] Planning docs committed to `main` — *done when* commit is visible in `git log`
- [x] GitHub repo exists and is **public** — https://github.com/SumanBR321/team-data-hub
- [ ] Cloud account ready (free/student tier) — *done when* developer can create resources ⛔ card declined (A-03)
- [ ] **Budget alert set** (R-21) — *done when* alert is visible in the billing console + screenshot taken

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
- [ ] First-Admin mechanism decided (P-01)
- [ ] **Architecture approved by developer** → record in decision log

## Phase 3 — Build (one step = small reviewed commits; each step ends green in CI)
- [ ] **3.1 Scaffold** — Next.js + TS, Vitest, pino logger, `/api/health`, Dockerfile, docker-compose (app + Postgres 16), `.env.example`, `.gitignore` for `.env` — *done when* `docker compose up` serves `/api/health` = ok
- [ ] **3.2 CI** — GitHub Actions on every push: install, typecheck, tests (Postgres service), gitleaks, `npm audit --audit-level=high` — *done when* a push shows all jobs green
- [ ] **3.3 Database** — `001_schema.sql`, `002_roles.sql` (hub_owner/hub_app/hub_job), `003_rls.sql`, migrate script, seed (org, 2 teams, Admin from env, test users), `db/queries/examples.sql` — *done when* migrate + seed work on an empty DB and example JOIN/aggregate queries run
- [ ] **3.4 RLS tests** — per-role integration tests (Member/Manager/Admin, cross-team = 0 rows) — *done when* tests pass in CI
- [ ] **3.5 Demo repos** — 2 public repos with pinned lockfiles (jquery 3.4.1, lodash 4.17.15, minimist 1.2.5 / mongo-express 0.53.0, systeminformation 5.3.0) + one v1-lockfile repo for the failure case — *done when* URLs recorded and fixtures captured
- [ ] **3.6 Collect + raw store** — github, osv, kev, epss clients → `raw_responses` (hash de-dup) — *done when* unit tests with recorded fixtures pass
- [ ] **3.7 Process** — lockfile parser, OSV normaliser, enrich, rank + reason + fix hint, reconcile — *done when* unit tests (incl. v1 rejection, scoped names, closing rules) pass
- [ ] **3.8 Orchestration** — `scanRepo`, `scan_runs` with per-stage timings, `activity_log` events, `scan:all`, `reprocess` scripts, failed scan closes nothing — *done when* a full local scan of the demo repos gives the expected findings
- [ ] **3.9 Sign-in** — Auth.js Google, invite check, not-invited page, `withUser` RLS context — *done when* invited user signs in locally, uninvited sees the page
- [ ] **3.10 Services + API** — permissions, repos (URL validation), scan trigger (rate limit), assign, fix-pushed, invites, move user (`needs_reassignment`), orgs/teams, activity — *done when* API role tests pass
- [ ] **3.11 Views** — fix queue, finding detail, repos, team dashboard, org summary, users, activity — *done when* each role sees the right screens locally
- [ ] **3.12 Eval** — `scripts/eval.ts` → `docs/eval-results.md` (E1–E12, W1–W5) — *done when* the table has expected vs actual filled
- [ ] **3.13 Deploy** *(needs cloud account)* — managed Postgres, container service, scheduled job, secrets, CI deploy job, logs visible in console, budget alert — *done when* live URL works for all 3 test accounts
- [ ] **3.14 B-02** — measure scan timings (p50/p95), add OSV detail cache, measure again — *done when* before/after numbers recorded

## Phase 4 — Testing & evaluation
- [ ] Unit/integration tests for collection, storage, processing, presentation (R-05)
- [ ] Tests for **data separation** (org/team/user) and **role separation** (S-05)
- [ ] ≥ 10 evaluation cases, ≥ 3 failing/weak, explained (S-06)
- [ ] Tests + scan green in CI on every push

## Phase 5 — Documentation
- [ ] README complete (all S-02 rows above)
- [ ] Safety note (S-08)
- [ ] Ops note + cost estimate (S-09)
- [ ] Decision log finalised (S-04)
- [ ] Part C one-pager written from `docs/ai-working-log.md` (S-10)
- [ ] Bonus write-ups (only for items marked "go")

## Phase 6 — Demo & submission
- [ ] Assessor test accounts verified on the live URL
- [ ] Video script: 2 roles → failure case → cloud tour → DB tour (≤ 5 min)
- [ ] Video recorded, on camera, audio checked, uploaded, link shareable
- [ ] Final secret scan of full git history
- [ ] Submission email sent (S-11)
