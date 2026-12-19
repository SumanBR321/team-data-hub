# architecture.md — Team Data Hub

> **Status:** draft for approval (17 Dec 2026). No code until the developer approves this (W-01).
> **Read with:** `requirements.md` (rules, IDs), `Checklist.md` (progress), `docs/decision-log.md` (why).
> Requirement IDs in brackets show what each part satisfies.

**One sentence:** a Manager who owns many repos gets one ranked list of fixes, each with its reason and an owner, and a fix closes only when the code proves it.

---

# Part 1 — High-level design (HLD)

## 1.1 Constraints that shape everything

| Constraint | Consequence |
|---|---|
| One developer (R-10, W-10) | One app, one database, one scheduled job. No queues, no microservices, no separate backend. |
| No cloud account (D-07, exception E-01) | Everything runs as Docker containers + PostgreSQL. **Submission is delivered as a local `docker compose` setup** (D-49); the same image would deploy unchanged to Azure Container Apps / Cloud Run / App Runner. |
| Must explain and change code live (G-02) | Plain SQL (D-15), no ORM; small modules with one job each. |
| 3.5 days | Cut order if late: B-02 cache improvement → "Upgrade to ≥ X" hint → org dashboard chart. Never cut: tests, segmentation, deployment, docs. |

## 1.2 Components

```mermaid
flowchart LR
  subgraph Users
    A[Admin] & M[Manager] & B[Member]
  end
  G[Google sign-in<br/>OAuth]
  subgraph App["One Docker container: Next.js + TypeScript"]
    UI[Pages<br/>server-rendered]
    API[Route handlers<br/>= thin HTTP layer]
    SVC[Services<br/>permissions, invites,<br/>assignments, activity]
    PIPE[Pipeline<br/>collect → store raw →<br/>process → findings]
  end
  JOB[Daily job<br/>same image, command<br/>'npm run scan:all']
  DB[(PostgreSQL<br/>one shared database<br/>RLS on team tables)]
  GH[GitHub]
  OSV[OSV.dev]
  KEV[CISA KEV]
  EPSS[FIRST EPSS]
  LOGS[[stdout JSON logs<br/>→ cloud console]]

  A & M & B --> UI --> API --> SVC --> DB
  UI -. sign in .-> G
  API --> PIPE
  JOB --> PIPE
  PIPE --> GH & OSV & KEV & EPSS
  PIPE --> DB
  App --> LOGS
  JOB --> LOGS
```

| Component | What it does | Requirement |
|---|---|---|
| Pages (Next.js server components) | Role-specific views (§2.9) | R-03 |
| Route handlers | Parse + validate input, call a service, return JSON/redirect. No business logic. | R-05 |
| Services | Permission checks by role, invites, assignment, activity logging | R-08 |
| Pipeline | Collect, store raw, process, rank, reconcile. Each stage is a separate module, testable alone | R-01, R-02, R-04, R-05 |
| Daily job | Same container, different command; triggered by the cloud scheduler | R-04 |
| PostgreSQL | One shared database: raw data separate from processed; RLS separates teams | R-02, R-07, R-11 |
| Google sign-in (Auth.js) | Proves identity only. **What** a user may do comes from our `users` table | R-09 |
| Logs | Structured JSON to stdout; every cloud console collects stdout automatically | R-25 |

## 1.3 Data pipeline (raw → clean → normalised → findings)

```mermaid
flowchart TD
  T[Trigger: daily job · Manager 'Refresh' · Member 'Fix pushed'] --> S0[0. Start scan_run<br/>rate limit: 1 per repo per minute]
  S0 --> C1[1. COLLECT GitHub<br/>latest commit SHA + package-lock.json at that SHA]
  C1 --> R1[(raw_responses)]
  R1 --> P1[2. PARSE lockfile<br/>validate v2/v3 → list of name@version]
  P1 --> D1[(dependencies)]
  P1 --> C2[3. COLLECT OSV querybatch<br/>which name@version have flaws?]
  C2 --> R2[(raw_responses)]
  R2 --> C3[4. COLLECT OSV details<br/>only for flaws new or modified]
  C3 --> R3[(raw_responses)]
  R3 --> N1[5. NORMALISE flaws<br/>CVE alias, severity, fixed versions, withdrawn]
  N1 --> V1[(vulnerabilities)]
  V1 --> E1[6. ENRICH<br/>KEV: latest catalog ≤ 24h old<br/>EPSS: batched by CVE]
  E1 --> R4[(raw_responses)]
  E1 --> V1
  V1 --> F1[7. BUILD FINDINGS<br/>group flaws per name@version · rank · reason · fix hint]
  F1 --> F2[8. RECONCILE with open findings<br/>new → open · gone → close with evidence]
  F2 --> FD[(findings + finding_vulnerabilities)]
  F2 --> AL[(activity_log)]
  F2 --> S9[9. Finish scan_run<br/>status, per-stage timings]
```

**Rules that make the pipeline safe and testable**

1. **Raw first, always.** Every provider response is stored verbatim in `raw_responses` *before* it is parsed (R-02). If parsing fails, the raw data is still there to inspect.
2. **Processing never calls the network.** Stages 2, 5, 7 and 8 read from stored raw data or from tables. So they can be tested with recorded fixtures, and a bug fix can be **re-run over old raw data** (`npm run reprocess -- --scan <id>`) without re-fetching.
3. **A failed scan never closes anything.** If any collect step fails, the scan run is marked `failed`, open findings stay open, and the error is logged. (Closing only on evidence, D-24.)
4. **Idempotent.** Running the same scan twice on the same commit produces the same findings; nothing is duplicated (unique keys, §2.3).
5. **Shared public data is fetched once.** KEV is downloaded at most once a day; OSV flaw details are cached by ID and re-fetched only if OSV reports a newer `modified` time (this is the B-02 improvement we measure).

### Normalisation rules (what "clean" means)

| Input | Rule | Output |
|---|---|---|
| Lockfile `lockfileVersion` | Must be 2 or 3, else reject with *"Only npm lockfile v2/v3 supported"* (D-11) | — |
| Lockfile `packages` keys | Skip the root `""` entry and `link: true` entries. Name = text after the **last** `node_modules/` (handles scopes, e.g. `node_modules/@babel/core`). Keep `version`, `dev` flag. De-duplicate identical name@version. | `dependencies(repo_id, name, version, is_dev)` |
| Same name@version listed twice (once dev, once runtime) | Merge into one dependency; `is_dev` = true only if **every** copy is dev (D-48) | one `dependencies` row |
| Lockfile size | Reject > 20 MB; reject invalid JSON | clear error, scan `failed` |
| OSV `aliases` | First `CVE-…` alias, else `null` (≈9% have none → no KEV/EPSS) | `vulnerabilities.cve_id` |
| OSV severity | `database_specific.severity` → `CRITICAL=4, HIGH=3, MODERATE=2, LOW=1`, missing → `0 (UNKNOWN)` | `severity`, `severity_rank` |
| OSV `affected[].ranges[].events.fixed` | For this package, the lowest fixed version **above** the current version (compared with `semver`) | `finding_vulnerabilities.fixed_version` |
| OSV `withdrawn` | Withdrawn advisories are ignored | — |
| KEV `vulnerabilities[]` | Match on `cveID`; keep `dateAdded` | `in_kev`, `kev_date_added` |
| EPSS `data[]` | Parse string → number (0–1); keep `percentile` and score `date` | `epss`, `epss_percentile` |
| All text from providers | Treated as **untrusted**: stored as text, rendered escaped (never as HTML) | — |

### Ranking (the "why it ranks here" reason, B-03)

A finding groups all flaws of one `name@version` in one repo (D-13). It takes the **worst** value of each signal across its flaws, then sorts:

1. `in_kev` — actively exploited first
2. `max_epss` — higher chance of exploitation next
3. `max_severity_rank` — then severity
4. `flaw_count` — then more flaws

Development-only libraries (`is_dev`) are ranked the same way but carry a **"dev"** badge, and the queue can hide them (D-37). Findings store `is_dev`.

Reason text is built from the same values, e.g.
`Actively exploited (CISA KEV since 2025-01-23) · 21% chance of exploitation (EPSS) · MODERATE · 2 flaws`.
Fix hint: **"Upgrade to ≥ X"** where X = highest of the per-flaw minimum fixed versions; *"No fixed version published"* if any flaw has none.

### Reconcile (how findings open and close)

| Situation after a **successful** scan | Action | Activity log |
|---|---|---|
| Vulnerable name@version found, no open finding | Insert finding `open` | `finding.opened` |
| Open finding still present | Update rank/reason only (assignee unchanged) | — |
| Open finding's name@version **no longer in lockfile** | `closed`, `close_reason='upgraded_or_removed'`, `closed_by_scan_id`, `evidence_commit_sha` | `finding.closed` |
| name@version still there but **no flaws left** (advisory withdrawn/changed) | `closed`, `close_reason='advisory_changed'` | `finding.closed` |
| Same name@version reappears later | New finding (history kept) | `finding.opened` |
| Old version gone but the **new version is still vulnerable** (e.g. upgraded 3.4.1 → 3.4.2, fix needs ≥ 3.5.0) | Old finding `closed` (`upgraded_or_removed`), new finding `open` for the new version, linked in its timeline; the Member sees **"Upgrade pushed, but the new version is still vulnerable — needs ≥ X"** | `finding.closed` + `finding.opened` |

There is **no manual close** (D-24).

**What counts as proof (D-38):** the scan reads the **latest commit on the repo's default branch** (a fix on another branch or an unmerged PR doesn't count), re-parses the lockfile at that commit, re-queries OSV for every package, and only then reconciles. The closing commit SHA is stored as evidence and shown on the finding.

## 1.4 Request flow (sign-in → data)

1. User clicks *Sign in with Google* → Auth.js → Google → back with a verified email.
2. `signIn` callback: allow only if a `users` row with that email exists (invited). Otherwise → **"You're not invited yet — ask your Admin"** page; logged as `auth.denied` (stdout only, no DB row created).
3. Session is a signed cookie (JWT) holding only the user id. **On every request** we load the user's current role/team from the DB, so a role change takes effect immediately.
4. Every DB call for a request runs in a transaction that first sets the RLS context:
   `SELECT set_config('app.user_id',$1,true), set_config('app.role',$2,true), set_config('app.team_id',$3,true), set_config('app.org_id',$4,true);`
   `true` = local to this transaction, so a pooled connection never leaks one user's context to the next.
5. RLS decides **which rows** the user can touch (tenant scoping). The service layer decides **which actions** their role allows (§2.6). Two independent layers.

## 1.5 Deployment view (cloud-neutral, D-07; delivered locally under E-01)

| Piece | Local (now) | Cloud (once the account exists) |
|---|---|---|
| App | `docker compose up` (app + Postgres) | Container service: Azure Container Apps / Cloud Run / App Runner |
| Database | Postgres 16 container | Managed PostgreSQL (R-15) |
| Daily job | `npm run scan:all` | Scheduled job running the same image |
| Secrets | `.env` (git-ignored) + `.env.example` | Cloud secret store / CI secrets |
| Logs | Terminal | Cloud console log viewer (R-25) |
| CI/CD | GitHub Actions: tests + scans on every push | + deploy job on `main` (R-22) |

```mermaid
flowchart LR
  DEV[git push main] --> CI[GitHub Actions]
  CI --> T[typecheck + unit + integration tests<br/>Postgres service container]
  CI --> SEC[gitleaks secret scan<br/>npm audit dependency scan]
  T & SEC --> IMG[docker build]
  IMG --> SMOKE[compose smoke test<br/>/api/health = ok]
  SMOKE --> PUB[publish image to<br/>GitHub Container Registry]
  PUB -.-> DEP[deploy to cloud<br/>only if an account exists]
```

### Delivery mode used for submission: local Docker (exception E-01, D-49)

No cloud account could be created (card declined on GCP and Azure). The stakeholders approved delivering a **Dockerized configuration that runs locally**, with the cloud issue stated in the submission (decision log §5, exception E-01). The cloud column above stays as the documented target.

```mermaid
flowchart LR
  subgraph Compose["docker compose up (assessor's or developer's machine)"]
    DB[(db<br/>postgres:17<br/>data volume)]
    SETUP[setup — one-shot<br/>create accounts, migrate, seed,<br/>first scan, then exit]
    APP[app<br/>Next.js on :3000<br/>/api/health healthcheck]
    SCHED[scheduler<br/>daily scan 02:00 IST]
  end
  SETUP --> DB
  APP --> DB
  SCHED --> DB
  APP & SCHED --> NET[GitHub · OSV · KEV · EPSS]
  USER[Browser http://localhost:3000] --> APP
  APP -. sign in .-> G[Google OAuth<br/>redirect to localhost]
```

| Service | Image | Starts when | Job |
|---|---|---|---|
| `db` | `postgres:17` | first | Database, data kept in a named volume |
| `setup` | our image (tools target) | `db` healthy | `db:setup` → `db:migrate` → `db:seed` → first scan of the seeded repos; exits 0 |
| `app` | our image (standalone server) | `setup` finished OK | The web app; healthcheck calls `/api/health` |
| `scheduler` | our image (tools target) | `setup` finished OK | Sleeps until 02:00 IST, runs `scan:all`, repeats |

- **Secrets:** `.env` beside the compose file (copied from `.env.example`). Assessors receive the real values **only in the submission email** (D-51).
- **Google sign-in locally:** the OAuth client allows `http://localhost:3000/api/auth/callback/google`; the 3 test accounts are listed as test users.
- **Logs (R-25 adapted):** `docker compose logs -f app scheduler` shows the same JSON lines a cloud console would.
- **Automated deployment (R-22, D-50):** on every push to `main`, CI builds the image, runs this compose file and checks `/api/health`, then publishes `ghcr.io/sumanbr321/team-data-hub:<commit>` and `:latest`.
- **Docker image targets:** `run` (standalone server, smallest) and `tools` (adds the scripts and `pg` for setup/migrate/seed/scan). Both built from the one `Dockerfile`.


### CI pipeline on every push (R-23, R-24) — `.github/workflows/ci.yml`

Trigger: `on: push` (every branch) and `pull_request`. Any red job blocks the deploy job.

| Job | Tool | Fails the build when |
|---|---|---|
| `test` | `npm ci` → `tsc --noEmit` → `vitest run` (unit + integration against a **Postgres 16 service container**, migrations applied first) | any type error or failing test, incl. RLS / role tests |
| `secret-scan` | **gitleaks** over the pushed commits (full history on `main`) | any secret pattern found |
| `dependency-scan` | **`npm audit --omit=dev --audit-level=high`** | a HIGH/CRITICAL advisory in a runtime dependency (dev-only issues reported, not blocking — documented trade-off) |
| `eval` | `npm run eval` → uploads `eval-results.md` as a build artifact | **never** (weak cases are expected to "fail"; it reports, it doesn't gate) |
| `build` | `docker build` (both targets) | image doesn't build |
| `compose-smoke` | `docker compose up -d --wait` → `curl /api/health` → `docker compose down -v` | the full local stack doesn't start or isn't healthy |
| `publish` *(push to `main` only)* | push image to `ghcr.io/sumanbr321/team-data-hub` (`:<sha>`, `:latest`) using the built-in `GITHUB_TOKEN` | only after every job above is green (D-50) |
| `deploy` *(only if a cloud account becomes available)* | push image → run migrations → update container service + job | only runs on `main` after all jobs above are green |

Evidence for the video/README: the Actions tab showing green runs on every commit.

### Logs readable in the cloud console (R-25)

- The app and the job write **one JSON object per line to stdout** (pino). No log files, no log agent: every container service ships stdout to its console automatically.
- Every web request: `request_id, user_id, role, method, route, status, duration_ms`.
- Every scan: `scan.started` / `scan.succeeded` (with `timings_ms`) / `scan.failed` (with `error`, `provider`, `http_status`).
- Every denial: `permission.denied` / `auth.denied` / `scan.rate_limited` (level `warn`).
- Never logged: tokens, cookies, full lockfile bodies.
- **Local delivery (E-01):** `docker compose logs -f app scheduler`.
- Where to read them in a cloud: Azure → Log Analytics (`ContainerAppConsoleLogs_CL`); GCP → Logs Explorer (`resource.type="cloud_run_revision"`); AWS → CloudWatch Logs group of the App Runner service. Example query saved in the ops runbook (Part 3).

## 1.6 Security layers (summary for the S-08 safety note)

| Threat | Defence |
|---|---|
| Secrets in repo (G-05) | `.env` git-ignored; gitleaks in CI on every push; secrets only in CI/cloud secret store |
| User sees another team's data (R-07) | RLS in Postgres **and** role checks in services; tests for both |
| Forged role | Role is read from the DB on every request, never from the client |
| Server-side request forgery via "add repo" | Only `https://github.com/<owner>/<repo>` accepted (strict pattern); we build the GitHub URLs ourselves |
| Malicious/huge lockfile | Size limit, JSON parse in try/catch, schema check, only v2/v3 |
| Untrusted provider text (XSS) | Stored as text; React escapes on render; no raw HTML rendering |
| Abuse of scan button | 1 scan per repo per minute (429 + logged) |
| Tampering with history | `activity_log` is append-only for the app's DB account (no UPDATE/DELETE granted) |

---

# Part 2 — Low-level design (LLD)

## 2.1 Database accounts

| Account | Used by | RLS | Rights |
|---|---|---|---|
| `hub_owner` | migrations only | owns tables | everything |
| `hub_app` | web requests | **enforced** | SELECT/INSERT/UPDATE/DELETE on team tables via policies; SELECT on `vulnerabilities`; INSERT-only on `activity_log`; **no access to `raw_responses`** |
| `hub_job` | pipeline (daily job and on-demand scans, after the web layer checked permission) | `BYPASSRLS` | read/write pipeline tables, INSERT on `activity_log` |

## 2.2 Schema (11 tables)

```mermaid
erDiagram
  organisations ||--o{ teams : has
  organisations ||--o{ users : has
  teams ||--o{ users : "has (one team per user)"
  teams ||--o{ repos : owns
  repos ||--o{ dependencies : lists
  repos ||--o{ findings : has
  repos ||--o{ scan_runs : scanned_by
  findings ||--o{ finding_vulnerabilities : groups
  vulnerabilities ||--o{ finding_vulnerabilities : in
  users ||--o{ findings : assigned
  scan_runs ||--o{ raw_responses : fetched
  users ||--o{ activity_log : did
```

```sql
-- Tenancy
organisations (id serial PK, name text NOT NULL UNIQUE, created_at timestamptz DEFAULT now())

teams (id serial PK, org_id int NOT NULL REFERENCES organisations ON DELETE CASCADE,
       name text NOT NULL, UNIQUE (org_id, name))

users (id serial PK, email citext NOT NULL UNIQUE, name text,
       role text NOT NULL CHECK (role IN ('admin','manager','member')),
       org_id int REFERENCES organisations, team_id int REFERENCES teams,
       status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','disabled')),
       invited_by int REFERENCES users, last_login_at timestamptz,
       CHECK (role = 'admin' OR (org_id IS NOT NULL AND team_id IS NOT NULL)))

repos (id serial PK, team_id int NOT NULL REFERENCES teams ON DELETE CASCADE,
       owner text NOT NULL, name text NOT NULL, default_branch text,
       added_by int REFERENCES users, created_at timestamptz DEFAULT now(),  -- latest scan = newest scan_runs row
       UNIQUE (team_id, owner, name))

-- RAW (shared, public data; never shown directly in the UI)
raw_responses (id bigserial PK, provider text NOT NULL CHECK (provider IN ('github','osv','kev','epss')),
       request_key text NOT NULL,            -- e.g. 'github:lockfile:owner/repo@<sha>', 'osv:vuln:GHSA-…'
       http_status int NOT NULL, body jsonb, body_sha256 text NOT NULL,
       fetched_at timestamptz NOT NULL DEFAULT now(), scan_run_id int REFERENCES scan_runs,
       UNIQUE (provider, request_key, body_sha256))  -- identical body stored once

scan_runs (id serial PK, repo_id int REFERENCES repos ON DELETE CASCADE,  -- NULL = shared refresh (KEV)
       trigger text NOT NULL CHECK (trigger IN ('daily','manual','fix_pushed')),
       triggered_by int REFERENCES users, commit_sha text,
       status text NOT NULL CHECK (status IN ('running','succeeded','failed')),
       error text, started_at timestamptz DEFAULT now(), finished_at timestamptz,
       timings_ms jsonb)                     -- {"github":420,"osv_batch":310,"osv_details":1800,"kev":5,"epss":240,"db":90}  (B-02)

-- PROCESSED
dependencies (id bigserial PK, repo_id int NOT NULL REFERENCES repos ON DELETE CASCADE,
       name text NOT NULL, version text NOT NULL, is_dev boolean NOT NULL,
       scan_run_id int NOT NULL REFERENCES scan_runs, UNIQUE (repo_id, name, version))

vulnerabilities (id text PK,                  -- OSV id, e.g. GHSA-jpcq-cgw6-v4j6 (shared, public)
       cve_id text, summary text, severity text, severity_rank smallint NOT NULL,
       in_kev boolean NOT NULL DEFAULT false, kev_date_added date,
       epss numeric(6,5), epss_percentile numeric(6,5), epss_date date,
       osv_modified timestamptz NOT NULL, updated_at timestamptz DEFAULT now())

findings (id serial PK, repo_id int NOT NULL REFERENCES repos ON DELETE CASCADE,
       package text NOT NULL, version text NOT NULL, is_dev boolean NOT NULL DEFAULT false,
       status text NOT NULL CHECK (status IN ('open','closed')),
       in_kev boolean, max_epss numeric(6,5), max_severity_rank smallint, flaw_count int,
       rank_reason text NOT NULL, fix_hint text,
       assignee_id int REFERENCES users, assigned_by int REFERENCES users, assigned_at timestamptz,
       needs_reassignment boolean NOT NULL DEFAULT false,
       fix_pushed_at timestamptz,
       opened_at timestamptz DEFAULT now(), opened_by_scan_id int REFERENCES scan_runs,
       closed_at timestamptz, closed_by_scan_id int REFERENCES scan_runs,
       close_reason text CHECK (close_reason IN ('upgraded_or_removed','advisory_changed')),
       evidence_commit_sha text)

finding_vulnerabilities (finding_id int REFERENCES findings ON DELETE CASCADE,
       vulnerability_id text REFERENCES vulnerabilities,
       fixed_version text, PRIMARY KEY (finding_id, vulnerability_id))

-- AUDIT
activity_log (id bigserial PK, at timestamptz NOT NULL DEFAULT now(),
       actor_id int REFERENCES users,          -- NULL = system (daily job)
       action text NOT NULL,                   -- see §2.7
       entity_type text, entity_id text,
       org_id int, team_id int,                -- for RLS + filtering
       details jsonb)
```

Raw vs processed (R-02): `raw_responses` is the only table that stores provider data as received; everything in the *PROCESSED* block is derived from it and can be rebuilt by re-processing.

## 2.3 Indexes (R-14) and why

| Index | Serves |
|---|---|
| `findings (repo_id) WHERE status='open'` + partial **UNIQUE** `(repo_id, package, version) WHERE status='open'` | Team list of open findings; prevents duplicate open findings (idempotency) |
| `findings (assignee_id) WHERE status='open'` | Member's "mine" filter |
| `findings (repo_id) WHERE needs_reassignment` | Manager's "needs reassignment" banner |
| `repos (team_id)` | Every team-scoped query and RLS policy |
| `users (team_id)`, `users (email)` (unique) | RLS, sign-in lookup |
| `scan_runs (repo_id, started_at DESC)` | Last scan status; rate-limit check |
| `vulnerabilities (cve_id)` | KEV/EPSS enrichment by CVE |
| `raw_responses (provider, request_key, fetched_at DESC)` | "latest KEV catalog", re-processing |
| `activity_log (team_id, at DESC)`, `activity_log (org_id, at DESC)` | Activity views |

## 2.4 Row-level security policies (D-23)

Helper functions read the per-transaction context:

```sql
CREATE FUNCTION app_role()    RETURNS text AS $$ SELECT current_setting('app.role', true) $$ LANGUAGE sql STABLE;
CREATE FUNCTION app_team_id() RETURNS int  AS $$ SELECT nullif(current_setting('app.team_id', true),'')::int $$ LANGUAGE sql STABLE;

ALTER TABLE repos ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_scope ON repos FOR ALL TO hub_app
  USING      (app_role() = 'admin' OR team_id = app_team_id())
  WITH CHECK (app_role() = 'admin' OR team_id = app_team_id());
```

Same pattern on `findings`, `dependencies`, `finding_vulnerabilities`, `scan_runs` (via `repo_id IN (SELECT id FROM repos)` — which is itself RLS-filtered), `users` (own team, admin all), `teams` (own team, admin all), `activity_log` (SELECT own team / admin all; INSERT allowed; no UPDATE/DELETE granted).
Missing context = no rows (fails closed).

**Proof for the video:** `SET ROLE hub_app; SELECT set_config('app.role','member',false), set_config('app.team_id','2',false); SELECT count(*) FROM findings;` → only team 2's count.

## 2.5 Sign-in, invitations, first Admin

- Auth.js v5, Google provider, JWT session (no Auth.js DB tables needed).
- `signIn` callback: `SELECT … FROM users WHERE email = $1` (Google email must be verified). No row → deny. First login: `status='active'`, `last_login_at=now()`, log `auth.first_login`.
- Invite = insert a `users` row with `status='invited'` (D-18, D-22).
- **First Admin (D-30):** seed script reads `BOOTSTRAP_ADMIN_EMAIL` from the environment. No personal email is ever committed. Emails are visible only to the Admin in the UI; others see display names; logs use user ids.

## 2.6 Permission matrix (R-08) — enforced in `services/permissions.ts`

| Action | Member | Manager | Admin |
|---|---|---|---|
| View findings, repos, scan status | Own team (+ "mine" filter) | Own team | All orgs |
| View activity log | — | Own team | All |
| View org summary (counts by team) | — | — | Yes |
| "Fix pushed — re-check now" | Findings assigned to them | Own team | Yes |
| Manual refresh of a repo | — | Own team | Yes |
| Add / remove repo | — | Own team | Yes |
| Assign / reassign finding | — | To people in own team (incl. self) | Anyone in the repo's team |
| Invite user | — | Members into own team | Any role, any team |
| Change role / move user | — | — | Yes (last Admin can't be demoted) |
| Create org / team | — | — | Yes |
| Close finding manually | — | — | — (nobody, D-24) |

**Move / role change (D-25):** the user's open assigned findings keep their data, `assignee_id → NULL`, `needs_reassignment → true`; the team's Manager sees *"N findings need reassignment"*; logged as `finding.unassigned_by_move`.

## 2.7 Activity log — who did what (D-26)

Two kinds of logs, on purpose:

| | `activity_log` table | stdout JSON logs |
|---|---|---|
| Audience | Admin / Manager in the app | Developer in the cloud console |
| Content | Business events: who did what to which thing | Technical: requests, errors, timings, provider failures |
| Retention | Kept with the data | Cloud log retention |

Logged actions: `auth.first_login`, `user.invited`, `user.role_changed`, `user.moved`, `org.created`, `team.created`, `repo.added`, `repo.removed`, `scan.started`, `scan.succeeded`, `scan.failed`, `scan.rate_limited`, `finding.opened`, `finding.closed`, `finding.assigned`, `finding.unassigned_by_move`, `finding.fix_pushed`, `permission.denied`.

stdout log line format (pino): `{"ts","level","msg","request_id","user_id","role","route","status","duration_ms","scan_run_id","provider","error"}`.

## 2.8 Code layout (module = one job; each testable alone, R-05)

```
src/
  app/                         Next.js pages + route handlers (thin)
  lib/db.ts                    pool + withUser(user, fn): transaction with RLS context
  lib/auth.ts                  Auth.js config, signIn callback, currentUser()
  lib/log.ts                   pino logger
  services/                    permissions.ts, invites.ts, users.ts, repos.ts, assignments.ts, activity.ts
  pipeline/
    collect/                   github.ts, osv.ts, kev.ts, epss.ts      (network only; return raw)
    store/raw.ts               saveRaw(), latestRaw()                  (DB only)
    process/                   lockfile.ts, normaliseOsv.ts, enrich.ts, buildFindings.ts, rank.ts, reconcile.ts   (pure functions)
    scanRepo.ts                orchestrates one repo: stages 0–9
    scanAll.ts                 daily job: KEV once, then each repo (concurrency 5)
db/
  migrations/001_schema.sql, 002_rls.sql, 003_roles.sql
  seed/seed.sql (+ seed.ts for env-based emails)
  queries/examples.sql         JOIN/aggregate queries to practise (R-13)
scripts/                       migrate.ts, seed.ts, scan-all.ts, reprocess.ts, eval.ts
tests/
  unit/                        lockfile, normaliseOsv, rank, reconcile, permissions
  integration/                 RLS per role, API routes per role, scanRepo with recorded fixtures
  fixtures/                    recorded raw responses (from the feasibility check)
  eval/cases.ts                eval runner → docs/eval-results.md
Dockerfile, docker-compose.yml, .env.example, .github/workflows/ci.yml
```

## 2.9 Views (R-03)

> Full page-by-page spec, states, theme and buttons per role: **`docs/ui-spec.md`** (the contract for step 3.11).

| View | Who | Format suited to the data |
|---|---|---|
| **Fix queue** (team) | Member, Manager | Ranked table: rank, package@version, repo, reason badges (KEV / EPSS % / severity / **dev**), fix hint, assignee, status; filters: mine, needs reassignment, hide dev |
| **Finding detail** | All in team | Flaw list with IDs (links to OSV), fixed versions, timeline from `activity_log`, evidence commit for closed |
| **Repos** | Manager, Admin | Table: repo, last scan time/status/duration, open findings; Add repo, Refresh |
| **Team dashboard** | Manager | Counts by severity + exploited, open vs closed over time (small chart) |
| **Org summary** | Admin | Aggregate table/bar chart: open findings by team (the R-13 aggregate query) |
| **Users** | Admin (all), Manager (own team, invite members) | Table: email, role, team, status; invite form |
| **Activity** | Manager (team), Admin (all) | Reverse-chronological log, filter by action |
| **Not invited** | Uninvited sign-in | Message only (failure case for the video) |

## 2.10 API (route handlers)

| Method & path | Role | Notes |
|---|---|---|
| `GET /api/findings?filter=mine\|needs_reassignment&repo=&severity=&status=&hide_dev=` | all | RLS-scoped |
| `GET /api/findings/:id` | all | 404 if not visible (RLS) |
| `POST /api/findings/:id/assign {userId}` | Manager, Admin | assignee must be in repo's team |
| `POST /api/findings/:id/fix-pushed` | assignee, Manager, Admin | triggers `scanRepo(trigger='fix_pushed')`; returns `closed` / `still_vulnerable` / `not_merged` / `failed` |
| `GET/POST /api/repos`, `DELETE /api/repos/:id` | Manager, Admin | URL validation |
| `POST /api/repos/:id/scan` | Manager, Admin | rate-limited |
| `GET/POST /api/users`, `PATCH /api/users/:id` | Admin; Manager (invite member only) | |
| `POST /api/orgs`, `POST /api/teams` | Admin | |
| `GET /api/activity` | Manager, Admin | |
| `GET /api/stats/team` | Manager, Admin | summary strip + team dashboard counts (added from `docs/ui-spec.md` §6) |
| `GET /api/stats/org` | Admin | org summary aggregate (R-13) |
| `GET /api/orgs`, `GET /api/teams` | Admin (Manager: own team) | pickers on the Users page |
| `GET /api/health` | public | DB ping, for the cloud health check |

All inputs validated with `zod`; errors return `{error}` with 400/403/404/429.

## 2.11 Testing (S-05) and evaluation (S-06)

| Layer | Tool | Examples |
|---|---|---|
| Unit (pure) | Vitest | lockfile parsing (v1 rejected, scoped names, dedupe), OSV normalisation, ranking order, fix hint, reconcile open/close |
| Integration | Vitest + real Postgres (CI service container) | RLS: Member of team A sees 0 rows of team B; Manager can't invite a Manager; Member can't assign; failed scan closes nothing; rate limit |
| Pipeline | Vitest + recorded fixtures | `scanRepo` end-to-end without network |
| Eval | `scripts/eval.ts` → `docs/eval-results.md` | table below, expected vs actual |

### Evaluation (S-06) — how it works

**Tests vs evaluation — two different things:**

| | Automated tests (S-05) | Evaluation cases (S-06) |
|---|---|---|
| Question | "Does the code do what I wrote?" | "How good is the **system's answer**, and where is it wrong or weak?" |
| Result | Pass/fail; must all pass; gate CI | A report: **expected vs actual**, with a verdict and an explanation |
| Failing cases | Not allowed | **Required** (≥ 3) — honest limits of the approach, *not* bugs we plant |

**Rules so the evaluation is honest, not staged**

1. **Expected is written before running**, from an independent source: the advisory pages on osv.dev / GitHub, the CISA KEV catalog, the lockfile itself — not from our own output.
2. **Actual is produced by the runner**, never typed by hand: `npm run eval` runs the real pipeline over **pinned raw snapshots** (`tests/fixtures/eval/`, captured once on a fixed date) so results are repeatable; security cases run against the real API + Postgres in CI.
3. **Verdict:** ✅ pass · ⚠️ weak (works as designed but the answer is misleading) · ❌ fail (the system gives the wrong answer). Each ⚠️/❌ has a *why* and a *what would fix it*.
4. **Weak cases are limits of version-matching itself**, not bugs left in on purpose. Real bugs found by the eval get fixed and become tests.
5. Output: `docs/eval-results.md` (table below with the Actual and Verdict columns filled) + a summary line, e.g. *"14/17 pass, 3 weak, 0 fail"*.

**Evaluation cases** (expected values to be pinned from the snapshot date)

| # | Area | Case | Expected | Verdict expected |
|---|---|---|---|---|
| E1 | Detection | snyk-labs/nodejs-goof: jquery@2.2.4 | 1 finding, 4 flaws, KEV = yes (CVE-2020-11023), ranked #1 of 142 | ✅ |
| E2 | Detection | snyk-labs/nodejs-goof: minimist@1.2.5 | 1 finding, 1 flaw (GHSA-xvch-5gv4-984h), not KEV | ✅ |
| E3 | Ranking | snyk-labs/nodejs-goof (142 findings) | Top order: jquery@2.2.4 (KEV) → y18n (EPSS 69.6%) → st@0.2.4 (34.0%) → ejs (32.8%, CRITICAL) → mongoose@4.2.4 — as recorded in `docs/demo-repos.md` | ✅ |
| E4 | Closing | goof lockfile, then the same lockfile with jquery → 3.5.0 (fixture pair; live via a fork if P-04 = b) | jquery finding `closed`, `upgraded_or_removed`, evidence SHA recorded; the other 141 stay open | ✅ |
| E5 | Robustness | Contrast-Security-OSS/NodeTestBench (lockfile v1) | Scan `failed`, message "Only npm lockfile v2/v3 supported", nothing closed | ✅ |
| E6 | Robustness | OSV returns 500 mid-scan | Scan `failed`, open findings unchanged, `scan.failed` logged | ✅ |
| E7 | Input validation | `https://evil.com/x`, `github.com/a/b/../../c`, missing repo | Rejected (400 / 404), no network call to non-GitHub hosts | ✅ |
| E8 | Data separation | Member of team A requests a team B finding id | 404 (RLS returns no row) | ✅ |
| E9 | Role separation | Member tries to assign; Manager invites a Manager | 403 + `permission.denied` logged | ✅ |
| E10 | Access | Uninvited Google account | "Not invited" page, no DB row | ✅ |
| E11 | Abuse | Two scans of one repo within 60 s | Second → 429 | ✅ |
| E12 | Idempotency | Same scan run twice on the same commit | Identical findings, no duplicates, raw bodies stored once | ✅ |
| E13 | Closing | Partial upgrade: goof lockfile with lodash 4.17.4 → 4.17.19 (a version goof doesn't already contain) | Old finding closed; new finding open for 4.17.19 with "still vulnerable — needs ≥ X" | ✅ |
| E14 | Closing | Fix exists only on a non-default branch (scanner reads the default branch, D-38) | Finding stays open | ✅ |
| W1 | Ranking quality | nodejs-goof's 22 flaws without a CVE alias | No KEV/EPSS → ranked by severity only; an exploited flaw can sink | ⚠️ weak — KEV/EPSS are keyed by CVE; fix: map GHSA→CVE from other sources |
| W2 | Ranking quality | OWASP/NodeGoat: 96 of 138 findings are dev-only | Ranked like runtime dependencies (only a badge marks them) | ⚠️ weak — no reachability; fix: down-weight `is_dev` (needs stakeholder input) |
| W3 | Precision | KEV-listed jquery flaw in an app that never calls the vulnerable function | Still ranked #1 | ⚠️ weak — we match versions, not code; false urgency |
| W4 | Coverage | Repo with `yarn.lock` / no lockfile / private | "Unsupported" — **no findings ≠ safe** | ❌ fail for those users — out of scope (D-11) |
| W5 | Stability | Re-run E1–E3 on live data weeks later | Counts drift as OSV adds advisories | ⚠️ weak — why expected values are pinned to a snapshot |

### Each stage testable on its own (R-05) — how

| Stage | Test without the other stages |
|---|---|
| Collection | Provider clients tested with recorded HTTP responses (no network); one live "smoke" test per provider, skipped in CI by default |
| Storage | `saveRaw`/`latestRaw` against the CI Postgres: hash de-dup, latest-per-key |
| Processing | Pure functions fed with fixture JSON → expected rows (lockfile, OSV normalise, enrich, rank, reconcile) |
| Presentation | View-model functions (`toFixQueueRows`, `toTeamSummary`) unit-tested from fixture DB rows; route handlers tested per role (status code + JSON shape) |

### Seed data for assessment (S-07)

`npm run seed` creates, on an empty DB: organisation **Demo Corp** with teams **Payments** and **Platform**; the Admin (from `BOOTSTRAP_ADMIN_EMAIL`, pending P-01) and the three assessor test accounts (emails from env); the public test repos from `docs/demo-repos.md` (nodejs-goof → Payments; NodeGoat and NodeTestBench → Platform); then runs one scan so assessors see real findings immediately.

## 2.12 Capacity for 3,000 users (R-06, D-16)

- Daily job: ~1,500 repos × (1–2 GitHub calls + 1 OSV batch + few detail calls thanks to cache) → with a GitHub token (5,000 req/h) and 5 repos in parallel, well under an hour.
- Web: ~30 concurrent users, read-mostly, indexed queries → one small container instance + one small Postgres.
- Raw storage: identical bodies stored once (hash), so unchanged lockfiles add no rows; KEV (~2 MB) at most once a day. Retention: raw older than 90 days can be pruned (documented, not automated in v1).

## 2.13 AI in the product (R-16)

**None, on purpose.** Ranking must be deterministic and explainable line by line; an LLM would make the order unexplainable and the tests non-repeatable. AI was used during development (see `docs/ai-working-log.md`).

## 2.14 Open items

| Item | Blocking? |
|---|---|
| ~~Cloud account~~ (card declined) | resolved by Q-01 answer → local Docker delivery (E-01, D-49); P-05: Docker Desktop on the laptop |
| ~~First-Admin mechanism~~ | decided D-30 |
| Google OAuth client (Google Cloud console project, no billing) | Before sign-in step |
| GitHub read-only token | Before daily job at scale (dev works with 60/h) |
| 3 test Google accounts + recovery phone | Before submission |
| ~~Demo repos~~ | decided D-47: public test repos pinned to commits (`docs/demo-repos.md`); live closing demo P-04 |

---

# Part 3 — Operations (S-09): monitor, maintain, troubleshoot, limits, cost

## 3.1 Monitoring — how I know it's healthy

| Signal | Where | Alert |
|---|---|---|
| App is up | `GET /api/health` (DB ping) used by the container service's health probe | Cloud uptime check → email |
| Daily job ran and succeeded | `scan_runs` (status per repo) + `scan.failed` log lines | Log-based alert: any `scan.failed` with `trigger='daily'` for > 10% of repos, or no `scan.succeeded` in 26 h |
| Errors | stdout lines with `level=error` | Log-based alert on error count > N / 15 min |
| Speed (B-02) | `scan_runs.timings_ms`; request `duration_ms` | p95 checked weekly with the query below |
| Cost | Cloud budget (R-21) | Budget alert at 50 / 90 / 100 % |
| Security | CI gitleaks + npm audit on every push | Red build = email from GitHub |

```sql
-- Daily health check: scans per status in the last 24 h
SELECT status, count(*) FROM scan_runs WHERE started_at > now() - interval '24 hours' GROUP BY status;

-- p50 / p95 scan duration per stage (B-02)
SELECT percentile_cont(0.5)  WITHIN GROUP (ORDER BY (timings_ms->>'osv_details')::int) AS p50_osv_details,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY (timings_ms->>'osv_details')::int) AS p95_osv_details
FROM scan_runs WHERE status = 'succeeded' AND started_at > now() - interval '7 days';
```

## 3.2 Maintenance — routine work for one developer (~1 hour/week)

| Task | How often | How |
|---|---|---|
| Update dependencies of the hub itself | Weekly | Dependabot PRs on our repo; CI must be green before merge |
| Schema change | When needed | New numbered `.sql` migration; never edit an old one; runs in the deploy job |
| Prune old raw data | Monthly | `DELETE FROM raw_responses WHERE fetched_at < now() - interval '90 days' AND request_key NOT IN (latest per key)` (manual in v1) |
| Rotate GitHub token / OAuth secret | Every 90 days or on leak | Update in the secret store, restart; no code change |
| Provider API changes (OSV/KEV/EPSS format) | When a scan starts failing | Raw response is stored → fix the parser → `npm run reprocess` (no re-fetch) |
| Check eval drift | Monthly | Re-run eval on a fresh snapshot; compare with the pinned one |
| Backups | Automatic | Managed Postgres daily backups (point-in-time restore) |

## 3.3 Troubleshooting runbook

| Symptom | First look | Likely cause → fix |
|---|---|---|
| Site down / 500s | `/api/health`, error logs by `request_id` | DB unreachable / bad secret → check connection string, restart revision |
| A team's findings are stale | `scan_runs` for that repo | Daily job failed → read `error`; provider down → re-run `scan:all` later |
| Scans fail with 403 / 429 from GitHub | log `provider=github, http_status` | Token missing/expired or rate limit → rotate token, lower concurrency |
| A finding didn't close after the fix | finding detail → last scan's `commit_sha` | Fix not on the default branch, scan failed, or lockfile not regenerated → re-push / re-scan |
| User "can't see anything" | `users` row (role, team, status) | Not invited, wrong team, or RLS context missing → fix row; RLS tests cover the code path |
| Wrong ranking | `raw_responses` for that flaw | Provider data changed or parser bug → fix parser, `reprocess`, add a test |
| Unexpected access | `activity_log` (who did what, when) | Revoke/change role; audit trail shows history |

## 3.4 Main limitations (honest list for README and video)

1. **Version matching only** — no code analysis; a listed flaw may be unreachable (W3), devDependencies treated like runtime (W2).
2. **npm + `package-lock.json` v2/v3 + public GitHub repos only** — anything else is "unsupported", and **no findings ≠ safe** (W4).
3. **KEV/EPSS need a CVE** — ~9% of sampled flaws have none, so they rank on severity only (W1).
4. **One team per user** (D-14) — people in two teams need two accounts.
5. **No manual "accepted risk"** (D-24) — a finding stays open until code proves the fix.
6. **No push-triggered scanning** of users' repos — daily + manual + "Fix pushed" only.
7. **Scans run inside the web request** (no queue) — fine at ~1,500 repos; a queue would be needed at much larger scale.
8. **Raw-data pruning is manual** in v1.
9. **Overlaps Dependabot/Snyk** per repo — the hub's value is the cross-repo team queue, ownership and evidence-based closing.

## 3.5 Monthly cloud cost estimate for 3,000 users

Full calculation with official sources: **`docs/cost-estimate.md`** (prices fetched 17 Dec 2026 from the Azure Retail Prices API and the GCP/AWS pricing pages).

| Cloud | Estimate | Confidence |
|---|---|---|
| GCP | ≈ $14 / month | all unit prices from official pages |
| Azure | ≈ $26 / month (upper bound) | all unit prices from the official API; free grant not applied |
| AWS | incomplete | RDS price unverified |

Final proof for submission: pricing-calculator screenshot for the chosen cloud + its cost view after a few days live (Checklist 3.13).
