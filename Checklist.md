# Checklist.md — Team Data Hub

> **Agents: read this first.** It tells you where the project stands without the chat history.
> Rules live in `requirements.md` (IDs like `G-01`, `R-07`, `S-03`, `W-02`). **§0 Ground rules (G-01…G-07) override everything.** Update **📍 Current stage** at the end of every session.
> Mark items `- [x]` only when their **"done when"** condition is actually true. Put links/paths in **Evidence**.

---

## 📍 Current stage

| Field | Value |
|-------|-------|
| **Phase** | **1 — Ideation** (idea chosen: vulnerable-dependency fix queue, D-08; round 1 decided D-07…D-13) |
| **Next action** | Answer round 3 (stack + sign-in, permissions in depth, bonus B-02/B-03) → then Phase 2 `architecture.md` (HLD + LLD). Round 2 decided D-14…D-18 |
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
- [ ] Planning docs committed to `main` — *done when* commit is visible in `git log`
- [ ] GitHub repo exists and is **public** (or made public before submission) — *done when* URL is recorded above
- [ ] Cloud account ready (free/student tier) — *done when* developer can create resources
- [ ] **Budget alert set** (R-21) — *done when* alert is visible in the billing console + screenshot taken

## Phase 1 — Ideation (no code)
- [ ] Stakeholder email Q-01 (cloud account) **sent** — *done when* send date is in decision log
- [x] Project idea decided: target **users**, **use case**, **why multiple orgs/teams care** (D-08)
- [x] **≥ 3 separate data providers** chosen (R-01) — free, reliable, with auth/rate limits checked (D-09, `docs/data-feasibility.md`)
- [x] Scope, Member role, finding granularity, assessor access decided (D-10…D-13)
- [ ] Demo repos created with known vulnerable versions + expected results recorded
- [x] Usage assumptions for 3,000 users written (R-06) (D-16)
- [ ] Role permission matrix drafted: Admin / Manager / Member (R-08)
- [ ] What "org / team / user" segmentation means for this data (R-07)
- [ ] Stakeholder questions drafted (3–5) → **sent by developer** → logged with date in decision log
- [ ] Bonus items B-01…B-03: go / no-go decided and logged

## Phase 2 — Architecture (no code until approved — W-01)
- [ ] Cloud provider confirmed (leaning GCP)
- [ ] Stack chosen (language, web framework, frontend approach) — developer can defend it live
- [ ] Database chosen + schema drafted: orgs, teams, users, memberships/roles, raw data, processed data (R-02, R-11)
- [ ] Pipeline design: collect → store raw → process → present; each independently testable (R-04, R-05)
- [ ] Scheduler / automation mechanism chosen (R-04)
- [ ] Sign-in provider chosen (Google / Microsoft) (R-09)
- [ ] Managed service(s) beyond VM chosen (R-15)
- [ ] CI/CD design: tests + secret/dependency scan on every push, auto-deploy (R-22–R-24)
- [ ] Logging approach visible in cloud console (R-25)
- [ ] Secrets strategy (W-07)
- [ ] Architecture diagram drafted
- [ ] **Architecture approved by developer** → record in decision log → **replace Phase 3 below with concrete build steps**

## Phase 3 — Build *(placeholder — to be expanded step by step after Phase 2 is approved)*
- [ ] _Concrete steps to be added after architecture approval_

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
