# Decision Log — Team Data Hub

> Submission deliverable **S-04**. Records the questions asked, assumptions made, main trade-offs,
> and how each choice keeps the system manageable for **one developer**. Update it as you go (W-09).

## 1. Questions asked to stakeholders

| ID | Date sent | Question | Why it matters | Status | Answer / fallback assumption |
|----|-----------|----------|----------------|--------|------------------------------|
| Q-01 | 17 Dec 2026 | Card declined on GCP and Azure — is there an alternative you'd accept, or a provider you recommend? | Deployment is mandatory (G-04); blocks S-01, S-03, R-22, R-25 | **Answered 18 Dec 2026** | **Accepted fallback:** a Dockerized configuration that runs locally; the submission must state the cloud-account issue → exception E-01 (§5 below), D-49 |
| Q-02 | | Is it acceptable that "organisation → team → user" segmentation uses **one team per user**, or do your users commonly belong to several teams? | Drives the schema (D-14) | Drafted — developer to send | Assumed one team per user |
| Q-03 | | Should a Manager be able to mark a finding **"accepted risk / won't fix"**, and if so who approves it? | Conflicts with "close only on evidence" (D-24) | Drafted — developer to send | Assumed no manual closing in v1 |
| Q-04 | | By "store raw data in a **shared database**", do you mean one database shared by all organisations (rows separated by tenant), or shared between pipeline stages? | Tenancy model (A-05) | Drafted — developer to send | Assumed one multi-tenant DB with RLS |
| Q-05 | | How should assessors sign in: are dedicated Google test accounts with shared passwords acceptable, or would you prefer we add your own Google emails as invited users? | S-01 assessor access (D-10) | Drafted — developer to send | Assumed test accounts, invite on request |

Status values: `Not sent` · `Sent — awaiting` · `Answered` · `No reply → assumed (see A-xx)`

## 2. Assumptions

| ID | Date | Assumption | Reason | Risk if wrong |
|----|------|------------|--------|---------------|
| A-01 | 17 Dec 2026 | Submission deadline is 20 Dec 2026 EOD IST | Developer's stated deadline | Late submission |
| A-03 | 17 Dec 2026 | ~~Cloud account will be obtained by 19 Dec morning~~ — **superseded 18 Dec by Q-01 answer** (local Docker delivery allowed) | Card declined on GCP and Azure | Cloud still welcome if it works; not a blocker any more |
| A-06 | 17 Dec 2026 | Cloud status: GCP and Azure free sign-ups reject the debit card; Azure for Students unavailable (college not registered); AWS not yet tried. AI-in-product (Q5) deferred | Developer report | Deployment still blocked (A-03 cut-off 19 Dec morning) |
| A-04 | 17 Dec 2026 | Expected users are engineering teams owning public npm repos | Scope decision D-11 | Non-npm teams get no value — documented limitation |
| A-05 | 17 Dec 2026 | "Shared database" (R-02) = **one PostgreSQL database used by all organisations, teams and pipeline stages**, with tenants separated by rows (org → team → repo), not one database per org. Public provider data (raw responses, flaw details) is stored once and shared; team-specific data (repos, findings, assignments) is per team | Wording of Part A | If they meant something else, the raw/processed split still holds — candidate stakeholder question |
| A-02 | 17 Dec 2026 | The "email us by Day 2" window for cloud-account problems has passed (brief received 14 Dec); the cloud account is self-served | Work started on day 3 | Account/billing issue blocks deployment — mitigated by setting it up first |

## 3. Decisions & trade-offs

| ID | Date | Decision | Alternatives considered | Trade-off / why | One-developer impact |
|----|------|----------|-------------------------|-----------------|----------------------|
| D-01 | 17 Dec 2026 | Planning docs (`requirements.md`, `Checklist.md`, this log) are committed to the repo | Keep them local/ignored | Shows method and AI usage to assessors; agents can read state without chat history | One place for state; no hidden context |
| D-02 | 17 Dec 2026 | Trunk-based: small reviewed commits straight to `main`; CI on every push | Feature branches + PRs | PR overhead not affordable in 3.5 days; brief only requires checks on every push | Less process; `main` kept deployable (W-06) |
| D-03 | 17 Dec 2026 | Agent writes code in small steps, developer reviews each before commit; developer owns core logic (access control, pipeline, DB queries) | Developer writes everything / agent writes everything | Speed vs. ability to explain and change code live | Developer can maintain and debug what they understand |
| D-04 | 17 Dec 2026 | Bonus items (IaC, cost/latency measurement, extra feature) not committed yet — decided during planning | Commit to all upfront | Avoid scope creep before core is deployed | Protects core deliverables |
| D-05 | 17 Dec 2026 | **Leaning** GCP (developer has some GCP experience, less AWS, none Azure) — **not final** | AWS, Azure | Familiarity reduces risk under the deadline | Fewer unknowns to learn |
| D-06 | 17 Dec 2026 | Part B (change request) out of scope until shortlisted | Design for it now | Time-boxed | — |
| D-07 | 17 Dec 2026 | **Cloud-neutral build, deployment deferred.** One Docker container + PostgreSQL + scheduled job command; config via env vars; logs as structured stdout; CI (tests + scan) on GitHub Actions from day one. Deploy step added once a cloud account exists (cut-off 19 Dec morning). | Wait for the account; use Vercel/Render (not allowed by brief) | Keeps building while the account is blocked; costs ~½ day of deploy work later | Same container runs on Azure Container Apps, Cloud Run or AWS App Runner — no rewrite |
| D-08 | 17 Dec 2026 | **Project: Team Data Hub for vulnerable dependencies.** Teams see one ranked fix list across their repos (exploited → EPSS → severity, each with its reason); a Manager assigns; a fix closes only when the repo proves it. Pitch: *"A Manager who owns many repos gets one ranked list of fixes, each with its reason and an owner, and a fix closes only when the code proves it."* | Other ideas | Overlaps Dependabot/Snyk per repo — **acknowledged openly**; our value is the cross-repo team queue + ownership + evidence-based closing | One app, one job, public data |
| D-09 | 17 Dec 2026 | **Providers: GitHub, OSV, CISA KEV, FIRST EPSS** (4 separate providers, R-01). All verified live on 17 Dec — see `docs/data-feasibility.md`. | Fewer providers | KEV/EPSS keyed by CVE; ~9% of sampled flaws had no CVE → severity fallback | All free, no keys except a read-only GitHub token |
| D-10 | 17 Dec 2026 | **Assessor access: 3 dedicated test Google accounts** (Admin, Manager, Member) in a seeded org with real provider data. Credentials shared only in the submission email, never in the repo. | Sandbox-per-sign-in with role switch; admin-only invites | Real data and real roles; **risk:** Google may challenge sign-ins from new devices → mitigation to decide in round 2 | No extra role-switch code to maintain |
| D-11 | 17 Dec 2026 | **Scope: public GitHub repos, npm, `package-lock.json` lockfileVersion 2 or 3 only.** v1 lockfiles, yarn/pnpm, private repos → rejected with a clear message (also the demo failure case). | Support every lockfile | v2/v3 is the npm default since npm 7 (2020) and lists every installed package with its exact version | One parser to maintain and test |
| D-12 | 17 Dec 2026 | **Member's job: "Fix pushed — re-check now"** on findings assigned to them. Triggers a re-scan of that one repo; only the evidence (new lockfile) closes the finding. | View-only; comments | Gives the Member a real, testable permission and demonstrates evidence-based closing | One endpoint, reuses the scan pipeline |
| D-13 | 17 Dec 2026 | **One finding = one vulnerable library version in one repo**, grouping all its flaws; ranked by its worst flaw. | One finding per flaw | Matches real work (one upgrade, one owner); less noise | Fewer rows to assign and explain |
| D-14 | 17 Dec 2026 | **Relational PostgreSQL, 9 tables; one team per user, role stored on the user row** (`admin`/`manager`/`member`). Raw provider responses in `raw_responses` (JSONB), separate from processed `dependencies`, `vulnerabilities`, `findings`, `finding_vulnerabilities`. | NoSQL; membership table (user in many teams) | Queries stay short enough to write by hand live (G-02). Limitation: a person can't be in two teams | Fewer joins, fewer bugs, easier to explain |
| D-15 | 17 Dec 2026 | **Plain SQL**: hand-written `.sql` migrations + a thin Postgres client; no ORM | Prisma / other ORM | Every query is readable SQL; migrations double as S-07 | Nothing generated or hidden to debug |
| D-16 | 17 Dec 2026 | **Usage assumptions (R-06):** 3,000 users, ~10 orgs, ~300 teams (~10 people), ~1,500 repos; ~10% daily active (300), peak ~30 concurrent; 1 daily refresh of all repos; read-heavy | — | One small Postgres + one container are enough | No scaling machinery needed |
| D-17 | 17 Dec 2026 | **Refresh: daily job for all repos + on-demand scan of one repo** (manual refresh, "Fix pushed") run while the user waits; max 1 scan per repo per minute. No queue. | Job queue / workers | A few seconds' wait is acceptable at this scale | No queue or worker to operate |
| D-19 | 17 Dec 2026 | **Sign-in: Auth.js (Google provider) inside Next.js.** Firebase Authentication is the backup if Auth.js blocks us. | Firebase Auth as primary | Auth.js is a library, not another service; only a Google OAuth client ID/secret needed | One fewer system and secret file |
| D-20 | 17 Dec 2026 | **One language, one app: Next.js + TypeScript** for pages, API, scanner and daily job | Next.js + Python FastAPI backend | Developer knows some Python, but two apps = two deploys, two test setups | Half the maintenance surface |
| D-21 | 17 Dec 2026 | **Bonus: B-02 yes** (per-stage scan timings in `scan_runs`, p50/p95 query, cache improvement measured before/after); **B-03 yes** (rank reasons, evidence-only closing, "Upgrade to ≥ X"); **B-01 no** unless the cloud account arrives early | All three / none | B-02 and B-03 reuse core work; IaC can't be tested without an account | No untested infrastructure code to maintain |
| D-22 | 17 Dec 2026 | **Permissions:** Admin only creates orgs/teams; Admin invites anyone, Manager invites Members into own team only, Member invites nobody; uninvited Google sign-ins see a "not invited" page (no row created); findings assignable only to people in the repo's team (Manager included), no self-assignment; a repo may be added by several teams, each with its own findings | Open self-service | Each rule = one role-separation test (S-05) | Small, explicit rule set |
| D-23 | 17 Dec 2026 | **Two-layer access control:** PostgreSQL **row-level security** scopes *which rows* (team / all for Admin) for every command on team tables; the service layer decides *which actions* each role may take. Web uses a non-owner DB account (`hub_app`, RLS enforced); the pipeline uses `hub_job` (BYPASSRLS) only after the web layer checked permission. Context set per transaction (`set_config(..., true)`) | App-level checks only; RLS for every action | Defence in depth for a shared multi-tenant DB; ~½ day extra; harder to debug → covered by per-role tests | Policies are one pattern repeated; a forgotten WHERE can't leak data |
| D-24 | 17 Dec 2026 | **No manual closing.** A finding closes only after a successful scan proves it (package gone/upgraded, or advisory changed). A failed scan never closes anything | `dismissed` status with reason | Keeps the core promise; "accepted risk" becomes a Part C stakeholder question (C-04) | No extra status/screens/tests |
| D-25 | 17 Dec 2026 | **Move/role change:** the user's open findings are kept, unassigned and flagged `needs_reassignment`; the team's Manager sees an in-app banner and reassigns | Keep assignment; auto-assign; email Manager | Nothing stays owned by someone who can't see it; no email service | One flag + one banner |
| D-26 | 17 Dec 2026 | **Activity log:** append-only `activity_log` table for business events (who did what, when, to which thing), visible to Managers (team) and Admin (all); plus structured JSON stdout logs for technical troubleshooting in the cloud console | Logs only; full event sourcing | Traceability for users and for the developer; app DB account can't UPDATE/DELETE it | One table, one helper function |
| D-27 | 17 Dec 2026 | **Sessions:** Auth.js JWT cookie holds only the user id; role/team re-read from DB on every request | DB sessions via Auth.js adapter | Role changes apply immediately; no Auth.js tables | Fewer tables to migrate |
| D-28 | 17 Dec 2026 | **Pipeline stages:** collect (network only) → store raw verbatim → process (pure functions, no network) → reconcile. Processing can be re-run over stored raw data. Identical raw bodies stored once (SHA-256); KEV fetched ≤ once/day; OSV details cached by id + `modified` | Fetch-and-transform in one step | Independently testable stages (R-05) with recorded fixtures; replay after a bug fix | Debug by re-running one stage on stored data |
| D-29 | 17 Dec 2026 | **No AI inside the product** (R-16) | LLM-generated summaries/ranking | Ranking must be deterministic, explainable and testable | No model costs, keys or flaky tests |
| D-30 | 17 Dec 2026 | **First Admin = P-01 (b):** seed script reads `BOOTSTRAP_ADMIN_EMAIL` from the environment. **No personal email anywhere in the repo** (code, seed, docs, tests, fixtures). Emails are shown **only to the Admin** in the UI; everyone else sees display names; logs use user ids, never emails | Email in seed file; ADMIN_EMAILS list | Privacy: the repo is public | One env var |
| D-31 | 17 Dec 2026 | **Local dev = P-02 (a):** PostgreSQL installed natively (~1 GB free on the laptop); Dockerfile kept but built only in CI | Docker Desktop; hosted dev DB | Fits disk space, works offline, real DB for RLS tests | No Docker to maintain locally |
| D-32 | 17 Dec 2026 | **Charts = P-03 (a):** server-rendered HTML/CSS bars, made interactive (hover shows numbers, click a bar to filter the fix queue), clean and consistent UI | Chart library | Nothing extra to learn or update | No chart dependency |
| D-33 | 17 Dec 2026 | **Admin sees every organisation** (no per-org admin) | Org-level admins | Brief: "Admin owns the whole application" | One admin rule |
| D-34 | 17 Dec 2026 | **Email visibility (amends D-30):** Admin sees all emails; a Manager sees emails of their own team (they invite them anyway); Members see display names only. No email in the repo or logs | Admin-only | Managers already know the emails they typed | Same RLS team scope |
| D-35 | 17 Dec 2026 | **Daily scan at 02:00 IST** | Other times | Outside working hours | — |
| D-36 | 17 Dec 2026 | **Our own repo: single branch (`main`)** — confirms D-02 | Feature branches | One developer, no merge conflicts | — |
| D-37 | 17 Dec 2026 | **"dev" badge** on findings from development-only libraries (`is_dev`), plus a "hide dev" filter; ranking unchanged | Down-rank dev libraries; ignore them | Honest without guessing how risky dev tools are (W2 stays a documented weak case) | ~10 lines |
| D-38 | 17 Dec 2026 | **Fix proof = latest commit on the scanned repo's default branch.** Unmerged fixes don't count. On each scan: re-read lockfile at that commit, re-query OSV for every package, then reconcile. If the upgrade is still vulnerable, the old finding closes and a new one opens with "still vulnerable — needs ≥ X" | Trust "fix pushed" clicks; scan any branch | Closing stays evidence-based | Same pipeline, one extra reconcile rule |
| D-39 | 17 Dec 2026 | **Versions (checked live 17 Dec):** Node 26 LTS, Next.js 16.5, PostgreSQL 17 (same locally and in every managed cloud), Auth.js v5 beta (fallback v4 / Firebase if incompatible), pg 8, Vitest 5, pino 10, zod 4, semver 7. Re-verified at step 3.1 install | Versions from memory (were outdated) | Current and supported | Pinned in `package.json` |
| D-40 | 17 Dec 2026 | **UI toolkit (U-01): Tailwind CSS + a few own components** (Button, Badge, Card, Table, Dialog, Toast); keep UI effort small | shadcn/ui | Every line explainable; least code | No component library to update |
| D-41 | 17 Dec 2026 | **Admin can deactivate a user (U-02):** `status='disabled'` → sign-in denied; their open findings → `needs_reassignment` (as D-25) | No deactivation | People leave; access must be removable | Reuses D-25 rule |
| D-42 | 17 Dec 2026 | **`architecture.md` and `docs/ui-spec.md` approved by the developer** → build starts (Phase 3) | — | — | — |
| D-43 | 17 Dec 2026 | **No raw DB pools outside `src/lib/db.ts`.** Only `asUser(user, fn)` (hub_app, sets RLS context in a transaction) and `asSystem(reason, fn)` (hub_job, logged) are exported | Export pools; trust each route | Found in architecture inspection: a raw pool lets a route skip the RLS context or bypass RLS with the job pool | One place guarantees context; routes can't get it wrong |
| D-44 | 17 Dec 2026 | **One permission module `can(user, action, target)`**; routes call it, role tests target it | Checks inside each route | 15+ routes × 3 roles scattered = easy to miss one | Rules in one file, tested once |
| D-45 | 17 Dec 2026 | **Team lookup only via `teamOf(user)`** (still one team per user) | Multi-team memberships now | Likely Part B change; isolating it costs minutes vs ~1 day for full multi-team now | Part B change touches one function + migration |
| D-46 | 17 Dec 2026 | **Sign-in lookup `findUserForSignIn(email)` runs as system** (RLS context doesn't exist yet at sign-in) | Security-definer SQL function | Simple, explicit, logged | One function |
| D-47 | 18 Dec 2026 | **Demo/test targets = existing public repos made for security testing** (snyk-labs/nodejs-goof, OWASP/NodeGoat, Contrast-Security-OSS/NodeTestBench, cr0hn/vulnerable-node), **pinned to commits**, lockfiles kept as test fixtures (`docs/demo-repos.md`) | Create our own small vulnerable repos | Recognisable to assessors, realistic size (~1,000 packages), no setup; we can't push fixes to them → closing is proven by fixture pairs (P-04 for a live demo) | No demo repos to maintain |
| D-48 | 18 Dec 2026 | **Lockfile parser merges duplicate name@version entries; `is_dev` only if every copy is dev** | Keep both rows; first copy wins | Found in real data (y18n@3.2.1 appears as runtime and dev in goof and NodeGoat); our unique key is repo+name+version | One rule, one test |
| D-49 | 18 Dec 2026 | **Local Docker delivery (exception E-01):** `docker-compose.yml` with `db` (PostgreSQL 17), `setup` (one-shot: accounts, migrations, seed), `app` (Next.js), `scheduler` (daily scan 02:00 IST); cloud issue declared in README, submission email and here | Keep waiting for a cloud account; non-allowed hosts | Stakeholders approved it; same image and config a cloud would run | One command to run everything |
| D-50 | 18 Dec 2026 | **Automated deployment without a cloud (R-22):** CI on every push to `main` runs a compose smoke test (`/api/health` must answer ok) and publishes a versioned image to GitHub Container Registry (public, free, no card) | No deploy step | Keeps "every push is automatically built, tested and released" true | GitHub-hosted; nothing to run |
| D-51 | 18 Dec 2026 | **Assessor secrets travel only in the submission email** (Google sign-in client id/secret, test-account passwords, `.env` values); never in the repo; kept valid ≥ 14 days, rotated afterwards | Commit a demo `.env`; dev-login bypass | G-05 forbids secrets in the repo; a login bypass would weaken R-09 | Rotate once after the review window |
| D-18 | 17 Dec 2026 | **Access by invitation (in principle):** a bootstrap Admin grants access; Admin creates orgs/teams and adds Managers/Members by email; unknown Google sign-ins see "not invited". Details in round 3. | Sandbox org per sign-in | Real org/team segmentation; assessors' test accounts are pre-invited | No self-service sign-up flow to maintain |

**P-04 — Live "fix closes the finding" demo (E4) with public repos we can't push to:** **decided 19 Dec: (b) fork, done at the final end-to-end test** (fork snyk-labs/nodejs-goof → add it in the app → push jquery 3.5.0 to the fork → "Fix pushed" → closed with commit proof; also try not-merged and still-vulnerable; then reset for the video). Until then closing is proven by the automated tests (E4, E13, E14).

**P-05 — Docker on the laptop:** **decided 19 Dec: (a) install Docker Desktop** (program on C:, disk image moved to D:) to run and record the local Docker delivery (E-01) for the video.

## 3a. Options considered (all resolved: P-01 → D-30, P-02 → D-31, P-03 → D-32)

**P-01 — How the first Admin is created** (options for the developer):

| Option | How | Pros | Cons |
|---|---|---|---|
| (a) Email hard-coded in `seed.sql` | Seed inserts `admin@…` | Simplest | Puts a personal email in a **public** repo |
| (b) **`BOOTSTRAP_ADMIN_EMAIL` env var read by the seed script** (recommended) | Seed inserts that email as Admin once (`ON CONFLICT DO NOTHING`) | Nothing personal in the repo; repeatable in every environment; normal Admin afterwards | One more env var |
| (c) `ADMIN_EMAILS` checked on every sign-in | Those emails are always Admin | No seeding | Admin can't be demoted in the UI; two sources of truth for roles |
| (d) First person to sign in becomes Admin | — | Zero setup | Anyone who finds the public URL first takes over — unsafe |
| (e) Manual SQL in the cloud console | — | — | Not automated or reproducible |

**P-02 — Local development without Docker Desktop (developer has little disk space)**

| Option | Disk on laptop | Notes |
|---|---|---|
| (a) **Dockerfile kept, but never built locally — CI builds it** + local PostgreSQL installed natively (~300–400 MB) | small | Recommended if ~1 GB free. Integration tests can run locally and in CI |
| (b) Dockerfile kept, CI builds it + a free hosted Postgres **for development only** (e.g. a no-card dev tier) | ~0 | No local DB; needs internet; dev data lives outside the laptop |
| (c) No Dockerfile; deploy from source (Cloud Run / App Service source deploy) | ~0 | Ties the deploy to one cloud's build system; less cloud-neutral (weakens D-07) |
| (d) Docker Desktop locally | several GB | Not possible on this laptop |

**P-03 — Charts in the dashboards:** (a) plain HTML/CSS bars rendered on the server, no library (recommended: nothing to learn or update), (b) a chart library such as Recharts.

## 4. How the design stays manageable for one developer

AI tools tend to suggest patterns built for large teams (microservices, queues, Kubernetes, separate frontend/backend). Each was weighed against one question: *can one person build, run and fix this at 2 a.m.?* (W-10)

| Choice | The large-team alternative we didn't take | Why it keeps the system manageable |
|---|---|---|
| **One app** (Next.js: pages + API + scanner) in one language, TypeScript (D-20) | Separate frontend and backend, or a Python backend | One codebase, one build, one test setup, one deploy |
| **Three moving parts:** app, PostgreSQL, one scheduled job (D-17) | Job queue + workers + cache | Nothing extra to monitor or restart; a scan of one repo simply runs while the user waits (now ~3.5 s, B-02) |
| **Plain SQL** migrations and queries (D-15) | An ORM | Every query is readable and debuggable in `psql`; migrations double as setup scripts |
| **Security in the database** — row-level security + least-privilege accounts (D-23, D-43) | Checks scattered through every route | A forgotten `WHERE` can't leak data; one policy file, 27 tests |
| **One permission function** `can()` (D-44) | Role checks inside each route | All rules in one file; one test table |
| **Raw first, processing pure** (D-28) | Fetch-and-transform in one step | Bugs are fixed by re-running processing on stored data (`reprocess`) — no re-fetching, no lost evidence |
| **Public providers, no keys** except an optional read-only GitHub token (D-09) | Paid security APIs | No contracts, quotas or key rotation beyond one token |
| **No AI inside the product** (D-29) | LLM summaries / ranking | Deterministic, testable, no model costs or keys |
| **Invitation instead of self-service sign-up** (D-18) | Sign-up flow, email verification, password reset | Google handles identity; no emails to send |
| **CI does everything on every push:** tests, secret + dependency scans, evaluation, full-stack smoke test, image publishing (D-50) | Manual release steps | A green push is a release; nothing to remember |
| **Docker Compose delivery** (D-49, E-01) | Kubernetes / IaC for a single machine | One file describes the whole system; same images a cloud container service would run |
| **Structured JSON logs + activity log** (D-26) | Separate logging/monitoring stack | Troubleshoot with `docker compose logs` and SQL; the cloud console reads the same lines |

**What it costs to run:** about an hour a week (dependency updates, a glance at scan health) — see `docs/operations.md`. **Deploy and roll back:** push to `main`; roll back by redeploying the previous image tag (`ghcr.io/sumanbr321/team-data-hub:<previous sha>`). **Known technical debt, accepted on purpose:** manual raw-data pruning, one team per user, no push-triggered scans, UI polish — each listed in the README limitations.

## 5. Exception E-01 — cloud deployment replaced by local Docker delivery (18 Dec 2026)

**Answer to Q-01 (decision log):** if no cloud account can be created, the app may be delivered as a **Dockerized configuration that runs locally**, and the submission **must state that there was an issue creating the cloud account**.
`requirements.md` is **unchanged** — it records what the brief asks for. This is the **only** deviation from it, approved by the authorised stakeholder contact. Nothing else is relaxed; this table says how each cloud-dependent requirement is handled.

| Rule | Status under E-01 | How it is still met, or honestly declared |
|---|---|---|
| G-04 / R-20 Deploy to Azure, AWS or GCP | ⚠️ Replaced by E-01 | `docker compose up` runs the full system locally (app, PostgreSQL, setup, daily scan). Cloud issue declared in README + submission email + decision log. Design stays cloud-neutral (D-07) with the cloud path documented |
| G-04 / R-21 Budget alert | ⚠️ Not applicable | No cloud account → no billing. Declared in README + submission email |
| R-15 Managed cloud service beyond a VM | ❌ Cannot be met locally — declared | Architecture names the managed services it targets (managed PostgreSQL, container service, scheduler); locally each runs as a container. Stated honestly, not hidden |
| R-22 Automated deployments | ✅ Still met | CI on every push to `main` builds the image, runs a **compose smoke test**, and **publishes a versioned image to GitHub Container Registry** (automated release, D-50) |
| R-25 Logs readable in the cloud console | ⚠️ Adapted | Same JSON logs, read with `docker compose logs`; unchanged code would be collected by any cloud console |
| R-26 / S-01 Deployed, accessible to assessors, 14 days | ⚠️ Adapted | Assessors run it with README steps; test accounts for Admin / Manager / Member; secrets (Google sign-in client, etc.) sent **only in the submission email**, never in the repo (G-05); kept valid ≥ 14 days |
| S-03 Video: tour of cloud resources | ⚠️ Adapted | Tour of the running containers (`docker compose ps`, logs) and the database; the cloud issue is said on camera |
| S-09 Monthly cloud cost for 3,000 users | ✅ Still met | Sourced estimate for the intended cloud deployment (`docs/cost-estimate.md`) |
| B-01 Infrastructure as code | ⏳ Unchanged (skipped, D-21) | `docker-compose.yml` is the infrastructure definition for local delivery |
| G-05 No secrets in the repo | ✅ Unchanged | `.env` ignored; assessor secrets only in the email |

If a cloud account becomes available before submission, the original rules G-04/R-15/R-20/R-21/R-25/R-26 apply again (Checklist 3.13-cloud).
