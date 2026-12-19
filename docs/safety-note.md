# Safety note (S-08)

How Team Data Hub keeps secrets out of the repository, validates input, handles untrusted data and controls access. Each point names the code or test that enforces it.

## 1. Secrets stay out of the repository

- **All secrets live in `.env`**, which git ignores (`.gitignore`: `.env`, `.env.*` except `.env.example`). `.env.example` holds names and dummy values only.
- **Nothing secret is in code, seed data, docs or tests:** the Google sign-in client, `AUTH_SECRET`, database passwords and the GitHub token are read from the environment. Even the Admin's email comes from `BOOTSTRAP_ADMIN_EMAIL` in `.env` (D-30), because the repo is public.
- **gitleaks scans the full git history on every push** (CI `secret-scan` job). A found secret fails the build.
- **Docker images never contain `.env`** (`.dockerignore`); compose passes it at run time.
- **Assessors get secrets only in the submission email** (D-51); they stay valid ≥ 14 days and are rotated afterwards.
- **Logs never contain secrets or emails:** the logger redacts `email`, `token`, `authorization` and `cookie` fields (`src/lib/log.ts`); the GitHub token travels only in a request header and is never logged; denied sign-ins log a reason, not the address.

## 2. Input validation

- **Every API input is validated with zod** before use (`src/services/*.ts`, `src/app/api/**`): ids are positive integers, emails are emails, roles and filters come from fixed lists. Bad input → 400 with the field names, never a crash (`tests/unit/api.test.ts`).
- **Repo URLs: only `https://github.com/<owner>/<repo>` is accepted.** We build every GitHub URL ourselves from the two parts, so a user can't make the server fetch another host (server-side request forgery). Rejected in tests: other hosts, `http://`, look-alike hosts, `../` tricks, query strings (`parseRepoUrl`, `tests/unit/collect.test.ts`, eval E7).
- **Provider identifiers are checked before they go into a URL:** OSV flaw ids match a strict pattern; only well-formed CVE ids are sent to EPSS; commit ids must be 40 hex characters.
- **Size limits:** lockfiles over 20 MB and oversized provider answers are refused; every outbound request has a 15-second timeout.
- **SQL injection:** every query uses parameters (`$1, $2 …`); user input is never concatenated into SQL.
- **Abuse:** at most one on-demand scan per repo per minute (429 + logged, eval E11).

## 3. Untrusted data

Everything that comes from outside — lockfiles from any public repo, and answers from GitHub, OSV, KEV and EPSS — is treated as untrusted.

- **Stored before it's understood, never executed:** raw answers go to `raw_responses` as data; nothing from a repo is installed, built or run. We only *read* `package-lock.json`.
- **Parsed defensively:** invalid JSON, an unsupported lockfile version or a mismatched provider answer makes the scan **fail cleanly** with a message — and a failed scan changes no finding (D-24, eval E5/E6).
- **Rendered as text, never as HTML:** provider text (flaw summaries) is shown through React, which escapes it; no raw-HTML rendering anywhere.
- **Numbers from providers are checked** (e.g. EPSS must be 0–1) and anything else is dropped.

## 4. Access control

- **Sign-in:** Google proves identity (verified email only). Access is **by invitation**: an email must already be in the `users` table; anyone else sees "not invited" and no row is created (eval E10). Deactivated users are signed out on their next request.
- **The session cookie holds only our user id** (encrypted by Auth.js); role and team are re-read from the database on every request, so changes apply immediately.
- **Two independent layers:**
  1. **Row-level security in PostgreSQL** decides *which rows* a person can see or change — own team, or everything for an Admin. Missing identity = no rows. Proven by 27 tests (`tests/integration/rls.test.ts`).
  2. **`can(user, action, target)`** decides *which actions* a role may take (`src/services/permissions.ts`, 21 tests).
- **Least-privilege database accounts:** the web app connects as `hub_app` (row-level security enforced, **no access to raw data**, **cannot edit or delete the activity log**); only the scanner uses `hub_job`; only migrations use `hub_owner`. The web code can't get a raw connection — only `asUser()` (identity set) or a logged `asSystem(reason)` (D-43).
- **Another team's data is indistinguishable from missing data:** asking for another team's finding id returns 404, not 403 (eval E8).
- **Every refused action is recorded** (`permission.denied` in the activity log, written in its own transaction so a rollback can't erase it) and logged.
- **Nobody can close a finding by hand** — only a scan that proves the fix (D-24).

## Known gaps

- Local delivery (E-01): no TLS between browser and app (localhost only); in a cloud the container service would terminate HTTPS.
- No rate limit on the API beyond scans; no account lockout (Google handles authentication).
- `npm audit` blocks only HIGH/CRITICAL advisories in runtime dependencies; dev-tool advisories are reported, not blocking.
