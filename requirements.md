# requirements.md — Team Data Hub (Progress Software AI Engineering Intern Assignment 2026)

> **Source of truth for what must be true.** Every rule below is **non-negotiable** unless it sits in the
> *BONUS* section. Coding agents: read this file + `Checklist.md` before doing anything. Do not rely on chat history.
>
> - **Hard deadline:** **20 Dec 2026, end of day (IST)** — live app, public repo, video, all documents.
> - **Brief received:** 14 Dec 2026 (seen 15 Dec night). Work started 17 Dec.
> - **Related files:** `Checklist.md` (progress), `docs/decision-log.md` (questions/assumptions/trade-offs), `docs/ai-working-log.md` (Part C raw notes).
> - Each requirement has an ID (`R-xx`). Reference IDs in commits, tests and the decision log.

---

## 0. Ground rules from the brief — NON-NEGOTIABLE

These come straight from the assignment's "Ground rules". They override anything else in this repo.

| ID | Ground rule | Enforced by |
|----|-------------|-------------|
| G-01 | **Use any AI tools you like** (coding assistants, chat models, agents), and **tell the assessors how you used them**. | W-09, `docs/ai-working-log.md`, S-10 |
| G-02 | **You must understand every line you submit.** In the follow-up call you will **explain and change your code live**. | W-02, W-03, W-04, §7 |
| G-03 | **Commit as you go.** The assessors review the commit history. | W-05 |
| G-04 | **Deploy to Azure, AWS or GCP** (free/student tier is enough) and **set a budget alert**. Cloud-account trouble had to be emailed in by Day 2 (that window has passed, see decision log A-02). | R-20, R-21 |
| G-05 | **Never put API keys or other secrets in the repository.** | W-07, R-24, S-08 |
| G-06 | **Questions are welcome and expected.** Parts of the brief are deliberately open, and good questions count in your favour (email the hiring contact). | W-08, `docs/decision-log.md` §1 |
| G-07 | **Your work must be your own.** Submissions substantially similar to another candidate's are rejected. | W-11 |

---

## 1. Working rules (how we build) — NON-NEGOTIABLE

| ID | Rule |
|----|------|
| W-01 | **No code before the architecture plan is approved** by the developer and recorded in `docs/decision-log.md` + `Checklist.md`. |
| W-02 | **Agent writes code in small steps; the developer reviews each step before it is committed.** The agent explains anything new (library, pattern, cloud service) in plain words. |
| W-03 | **Core logic must be owned by the developer** — role/data access control, the data pipeline (collect → store raw → process), and database schema/queries. The developer must be able to explain and change these live **without AI**. Boilerplate/config may be agent-written, but still reviewed. |
| W-04 | **The developer must understand every line submitted.** If a line can't be explained, it gets simplified or removed. |
| W-05 | **Trunk-based on `main`.** Small, frequent commits; Conventional Commit messages (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `ci:`, `infra:`). AI-assisted commits carry a `Co-Authored-By` trailer. No giant "final" commits. |
| W-06 | **`main` must always be deployable.** Run tests locally before pushing. A broken pipeline is fixed before any new feature work. |
| W-07 | **Never commit secrets** (API keys, OAuth client secrets, DB passwords, service-account JSON, `.env`). Use the cloud secret manager / CI secrets. `.env.example` with dummy values only. |
| W-08 | **Don't assume — ask.** Any ambiguity in the brief is logged in `docs/decision-log.md` as a question (to stakeholders) or an assumption (with reasoning). An AI assistant cannot speak for stakeholders. |
| W-09 | **Log as you go, not at the end.** Every notable AI success/failure goes to `docs/ai-working-log.md`; every decision/trade-off goes to `docs/decision-log.md`; `Checklist.md` "Current stage" is updated at the end of every work session. |
| W-10 | **One-developer test for every choice:** prefer managed services, fewer moving parts, boring tech the developer can defend live. Reject patterns designed for large teams (microservices, k8s, etc.) unless justified in the decision log. |
| W-11 | **Original work only.** No copying another candidate's/template project wholesale. |
| W-13 | **See it before committing.** After every build step the agent runs the app (`npm run dev`) and gives the developer: (1) what was built, (2) each file's job and how the files connect, (3) **links to open** where the change is visible (pages and API URLs), (4) a suggested commit message. No commit until the developer has looked at it and said "commit". |
| W-12 | **Scope over polish:** a simple system with clear decisions, good tests and an honest explanation beats a feature-rich one. Cut features before cutting tests, docs or deployment. |

---

## 2. Part A — functional requirements (MUST)

| ID | Requirement | Notes / open decision |
|----|-------------|-----------------------|
| R-01 | Collect data from **≥ 3 separate providers**. 3 endpoints of one provider = 1 source. | Providers: *TBD in ideation* |
| R-02 | Store **raw data** in a **shared database**, **separate** from cleaned/processed data. | e.g. raw vs processed tables/schemas |
| R-03 | Present data in a **web application** with views/formats suited to the data (tables, charts, etc.). | |
| R-04 | **Automate** data collection, storage, processing and presentation. | Scheduler: *TBD* |
| R-05 | Collection, storage, processing and presentation are each **independently testable**. | Drives module boundaries |
| R-06 | Designed for an expected user base of **3,000 users**; **usage assumptions stated** in README/decision log. | |
| R-07 | **Segment data access and views by organisation, team and user.** | Enforced server-side, tested |
| R-08 | **Role-based features:** **Admin** owns the whole app, **Manager** owns a team, **Member** is a regular user. Permissions per role decided and **explained**. | Permission matrix in README |
| R-09 | **Integrated sign-in** (Google or Microsoft). | |
| R-10 | Suitable for **development, operation and maintenance by one developer**. | See W-10 |
| R-11 | **Explainable database design:** related tables for orgs, teams, users and data (or a clear reason for NoSQL). | |
| R-12 | Include **schema/migration scripts** and **seed data**. | |
| R-13 | At least **one query that JOINs or aggregates** data. | Developer must write such a query live, no AI |
| R-14 | README says **why this database** and **what you would index**. | |
| R-15 | Use **≥ 1 managed cloud service beyond a VM** (managed DB, serverless function, container service, object storage). | |
| R-16 | Use **AI in the product is optional**; if used, explain its role. AI use during development must be explained (Part C). | |

## 3. Engineering & operations requirements (MUST)

| ID | Requirement |
|----|-------------|
| R-20 | **Deploy to Azure, AWS or GCP** (free/student tier OK). *Current leaning: GCP — not yet decided.* |
| R-21 | **Set a budget alert** on the cloud account (screenshot as evidence). |
| R-22 | **Automated application deployments** (CI/CD deploys on push to `main`). |
| R-23 | Pipeline runs **tests** on **every push**. |
| R-24 | Pipeline runs a **secret scan or dependency scan** on **every push**. |
| R-25 | App writes **logs readable in the cloud console**. |
| R-26 | App **deployed and accessible to assessors**, kept **live for 14 days** after submission. |
| R-27 | Dockerfile is **optional**. |

## 4. Submission deliverables (MUST) — tracked in `Checklist.md` → *Submission*

| ID | Deliverable |
|----|-------------|
| S-01 | **Live app link** + **sign-in instructions for assessors** (e.g. test accounts for Admin, Manager, Member). Live for 14 days. |
| S-02 | **Public GitHub repo** with a **README** covering: run locally, architecture, data model, deployment approach, known limitations, **simple architecture diagram**. |
| S-03 | **Demo video ≤ 5 min**, clear audio, **developer on camera**. Must show: deployed app working for **two different roles**, **one failure case**, a **short tour of cloud resources and the database**. |
| S-04 | **Decision log**: questions asked, assumptions made, main trade-offs, how choices keep the system manageable for one developer. |
| S-05 | **Automated tests** for the independently testable parts, **including data and role separation**. |
| S-06 | **≥ 10 evaluation cases** with **expected vs actual** results, **≥ 3 where the system fails or is weak**, with explanation. |
| S-07 | **Database setup/migration scripts + seed data** needed to assess the app. |
| S-08 | **Safety note**: keeping secrets out of the repo, input validation, handling untrusted data, access control. |
| S-09 | **Operations note**: how to monitor, maintain and troubleshoot; main limitations; **estimated monthly cloud cost for 3,000 users**. |
| S-10 | **Part C — AI working log & reflection, max ONE page** (see §5). |
| S-11 | **Submit by 20 Dec 2026 EOD (IST)** to the submission email *(address: TBD — confirm from the original email)*. |

## 5. Part C — AI working log & reflection (MUST, ≤ 1 page)

| ID | Content |
|----|---------|
| C-01 | The **three most useful things AI did**, and the **instructions given** to it. |
| C-02 | **≥ 2 times AI was wrong or misleading**, and how it was caught. |
| C-03 | **One technology not used before** this assignment, and how it was learned. |
| C-04 | **Three questions for stakeholders** before building version 2. |
| C-05 | **What you would do with one more week.** |

## 6. BONUS (optional — decide during planning; NOT yet committed)

Each item gets a go/no-go in `docs/decision-log.md` after weighing **value vs. time left before 20 Dec**.

| ID | Bonus item | Status |
|----|-----------|--------|
| B-01 | Infrastructure as Code (Terraform / Bicep / CloudFormation / etc.) | ⏳ Undecided |
| B-02 | Measurement of **cost or response time**, with **one improvement idea** | ⏳ Undecided |
| B-03 | Something not asked for that makes the hub **genuinely more useful** — with **why** it was added | ⏳ Undecided |

## 7. Follow-up call readiness (if shortlisted) — design for this from day one

- Walk through architecture & trade-offs in **10 min** → keep the architecture explainable on one diagram.
- **Explain any part of the code they pick** and **write a SQL query against your own DB without AI** → developer must know the schema by heart.
- **Make a small live change with AI tools, deploy it, show logs and cloud setup** → deploy pipeline must be fast and reliable; logs must be findable.

## 8. Out of scope (for now)

- **Part B (change request)** — only sent if shortlisted; ignored until then.
