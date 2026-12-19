# AI Working Log (raw notes → condensed into the 1-page Part C reflection, S-10)

> Add entries **as they happen** (W-09), especially every time AI was wrong, incomplete or misleading and how it was caught.
> The final Part C (`docs/part-c-reflection.md`) must be **≤ 1 page** and answer C-01…C-05.

## Tools used

| Tool | Used for |
|---|---|
| Claude Code (Claude Opus, desktop app) | Requirements extraction, questioning ("grill-me" skill), live data checks, architecture, docs |

## Log

| # | Date | What I asked (instruction) | What AI did | Verdict | How I verified / caught it |
|---|---|---|---|---|---|
| 1 | 17 Dec | "Act as a senior PM, follow a defined methodology, don't assume — ask me. Create `requirements.md` and `Checklist.md` from the brief, track submission items." | Asked questions in rounds with a recommended answer each, then wrote requirements with IDs (W-, R-, S-, C-, B-) and a checklist with "done when" conditions | ✅ Useful | Compared every ID against the brief's Part A, Part C and "What to submit" |
| 2 | 17 Dec | (same) | Noticed `.gitignore` ignored every `*.md` file, so the planning docs would never have been committed | ✅ Useful | Checked `.gitignore` myself |
| 3 | 17 Dec | (same) | **Missed:** the brief's *Ground rules* (understand every line, commit as you go, no secrets, own work…) were not listed as explicit rules | ❌ Incomplete | I re-pasted the ground rules and told it to add them → became §0 G-01…G-07 |
| 4 | 17 Dec | "Cross-check my proposal's data sources against the requirements" | Called OSV, CISA KEV, FIRST EPSS and GitHub live; proved all four work; found ~9% of flaws have no CVE (so no KEV/EPSS) | ✅ Useful | Results saved with dates in `docs/data-feasibility.md`; I can re-run the calls |
| 5 | 17 Dec | (same) | **Found the proposal wrong:** it said "KEV rarely matches npm"; live data showed 7+ npm packages in KEV (jquery, next, vite, mongo-express, systeminformation…) | ✅ Caught an error (candidate for C-02 if the proposal text was AI-generated) | Live KEV catalog vs OSV aliases |
| 6 | 17 Dec | Explain the demo-repo plan (round 1, Q6) | Explanation was too technical; I didn't understand that I had to **create** small repos with pinned old versions | ⚠️ Misleading by jargon | I said "I did not understand"; it re-explained step by step |
| 7 | 17 Dec | Design permissions | AI did **not** propose database-level protection; **I** suggested row-level security. AI then evaluated it (one-developer cost, pooled-connection pitfalls) and it became D-23 | ✅ Useful after my input | My own suggestion; trade-offs reviewed in the decision log |
| 8 | 17 Dec | Q12, same repo in two teams | AI answer was right, but I had to remind it of the brief's **"shared database"** requirement so the answer was tied to it | ⚠️ Incomplete | Re-read Part A; recorded as A-05 |
| 9 | 17 Dec | Write the architecture | **Missed** in the first draft: monitoring/maintenance/troubleshooting section, explicit CI-on-every-push spec, and how cloud logs are read | ❌ Incomplete | I asked "is S-09 / CI / logging in the architecture?" → it added §1.5 CI + logs and Part 3 Operations |
| 10 | 17 Dec | Cost estimate | **Gave cost ranges from memory** ("≈ $15–35 / month") with only a warning, no source | ❌ Misleading | I said "we need proof, can't assume" → it fetched official prices (Azure Retail Prices API, GCP/AWS pricing pages) into `docs/cost-estimate.md`; GCP came out ≈ $14, below its guessed range |
| 11 | 17 Dec | Evaluation cases | I wrongly placed the eval cases under Part C; AI corrected me (they're in "What to submit", S-06) and added rules so the eval is honest, not staged | ✅ Useful | Re-read the brief |
| 12 | 17 Dec | Keeping this log | AI **was not updating this log** after each correction; only the first entry existed | ❌ Process miss | I noticed and asked → entries 3–12 added |
| 13 | 17 Dec | "Pin the stack versions" | **Proposed outdated versions from memory** (Node 22, Next.js 15, PostgreSQL 16) | ❌ Outdated | Before using them, checked the npm registry, nodejs.org and postgresql.org: current are Node 26 LTS, Next.js 16.5, PostgreSQL up to 19; Auth.js v5 is still beta |
| 14 | 17 Dec | "Build step 3.1 (scaffold)" | When adding the Docker setting, **overwrote the generated `next.config.ts` and removed the Tailwind loader** — CSS silently stopped being processed | ❌ AI bug | A build warning ("Unknown at rule: @theme") → read the bundled Next.js 16 docs → restored the loader; rebuild clean |
| 15 | 17 Dec | (same) | Hit an npm peer-dependency conflict (Vitest 5 vs `@types/node` 20); fixed by upgrading the types to Node 26 instead of forcing the install | ✅ Useful | `npm install` succeeded without `--force`; 0 vulnerabilities |
| 16 | 17 Dec | "Build step 3.3 (database)", then "inspect the architecture against the brief" | AI wrote `src/lib/db.ts` exporting **raw connection pools** (`appDb`, `jobDb`). **I was suspicious of this before the inspection:** any route could query without setting the user's identity (row-level security would silently return 0 rows), or use the job pool and **bypass row-level security entirely**, and every route would repeat the same setup | ❌ AI design flaw, caught by me | My doubt was confirmed by the architecture inspection (codebase-design + grilling skills). Fixed before committing 3.3: pools made private; only `asUser()` (identity set in a transaction, RLS enforced) and `asSystem(reason)` (logged) exported (D-43); new test proves a Member sees only own team and an Admin sees all |

| 17 | 18 Dec | "Prepare demo repos for the scanner" | AI planned **3 new repos of our own** with pinned vulnerable versions | ⚠️ Worse option | **I suggested** using public repos made for security testing instead; AI then checked candidates live (nodejs-goof: 148 findings, 1 actively exploited) and pinned them to commits (D-47) |
| 18 | 18 Dec | (same) | AI ran a command that **deleted the old lockfile fixtures in the same step as downloading new ones**; the download failed (GitHub's 60/hour unauthenticated limit), so for a moment there were no fixtures | ❌ AI mistake | Noticed from the output; re-downloaded via `git ls-remote` + raw URLs, which don't use that limit. Lesson: never delete before the replacement succeeds |
| 19 | 18 Dec | (same) | While computing expected results, found real lockfiles list the **same package@version twice** (runtime and dev) | ✅ Useful | Would have broken our unique key in step 3.7; recorded as rule D-48 before writing the parser |
| 20 | 19 Dec | "Build step 3.6 (provider clients + raw storage)" | In the demo script AI saved all responses with `Promise.all` on **one** database transaction, i.e. several queries at once on one connection | ❌ AI mistake | The pg library printed a deprecation warning on the first run; changed to saving one at a time and re-ran (warning gone). Same rule applies to all pipeline code |
| 21 | 19 Dec | "Build step 3.7 (processing)" | AI wrote a test expecting jquery's CVE-2020-11023 EPSS score to be > 90%, mixing it up with the highest score across **all** of jquery's flaws (99%) | ❌ AI mistake | The test failed against the recorded fixture (84.9%); fixed the test to the recorded value |
| 22 | 19 Dec | (same) | Running our own pipeline on goof gave **142** findings, not the **148** in our docs: the earlier quick count (AI's Python check) counted runtime+dev duplicates twice | ⚠️ Earlier number wrong | Our code applies rule D-48; docs corrected to the computed numbers (goof 142/45 dev, NodeGoat 138/96 dev) |
| 23 | 19 Dec | "Build step 3.9 (Google sign-in)" | Two bugs in AI's first version: (1) one SQL parameter used as both a number and text (`$1` and `$1::text`) — PostgreSQL refused it; (2) integration test files ran in parallel against the one shared database and broke each other's counts | ❌ AI mistakes | Both caught by the test run; rewrote the query as two plain statements and made test files run one at a time (`fileParallelism: false`) |
| 24 | 19 Dec | "Build step 3.10 (permissions + API)" | AI's first `deny()` wrote the "permission denied" audit record **inside the same transaction it then aborted** — the rollback would have erased every record of refused actions (same flaw in the scan rate-limit log) | ❌ AI design flaw | Caught by AI while reviewing before running tests; both now write in their own transaction; a test proves a refused assign still leaves its record |

## Part C draft (fill from the log above)

- **C-01 Three most useful things AI did (+ the instruction):** candidates #1 (requirements → IDs + checklist), #4 (live data feasibility check), #7/#10 (RLS evaluation; official-price cost estimate)
- **C-02 ≥ 2 times AI was wrong/misleading (+ how caught):** candidates #16 (raw DB pools could bypass row-level security — my own suspicion), #10 (cost from memory), #9 (architecture missing S-09), #3 (missed ground rules), #5 (KEV/npm claim)
- **C-03 One new technology and how I learned it:** _(likely PostgreSQL row-level security or Auth.js — decide during build)_
- **C-04 Three stakeholder questions before v2:** "accepted risk" status (D-24); one team per user (D-14); devDependency weighting (W2)
- **C-05 One more week:** _(to fill at the end)_
