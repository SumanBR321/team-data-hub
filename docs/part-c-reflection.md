# Part C — AI working log and reflection

> One page. Full dated log of what AI did, where it was wrong and how I caught it: `docs/ai-working-log.md` (24 entries).
> I used **Claude Code** (Claude Opus) as planner, pair programmer and reviewer. I set the rules first (`requirements.md`): AI writes in small steps, I review every step, run it and see the output before each commit, and I own the core logic (access control, pipeline, SQL).

**Three most useful things AI did**
1. **Turned an open brief into a plan I could track.** *"Act as a senior product manager, follow a defined methodology, don't assume — ask me; produce requirements and a checklist an agent can follow without the chat history."* It interviewed me in rounds and produced `requirements.md` (every rule with an ID) and `Checklist.md` (each step with a "done when" test).
2. **Checked my idea against real data before I built it.** *"Cross-check the proposal's data sources."* It called GitHub, OSV, CISA KEV and EPSS live, showed all four work, and disproved a claim in my own proposal ("KEV rarely matches npm") — 7+ npm packages are actively exploited. It later found real lockfiles list the same version twice (runtime and dev), which would have broken our unique key (D-48).
3. **Built and tested the pipeline step by step with measurable proof.** From *"build step 3.x; show me the running output and a commit message"* it wrote each stage with tests on real recorded data (159 tests, 19 evaluation cases) and measured a real speed-up: scans from 23.8 s to 3.5 s (`docs/bonus.md`).

**Times AI was wrong or misleading, and how I caught it**
1. **Unsafe database access.** Its first `db.ts` exported raw connection pools: any route could skip the user's identity, or use the scanner's account and bypass row-level security. **I was suspicious of it**; an architecture review confirmed it, and it was fixed before commit (`asUser`/`asSystem` only, D-43).
2. **Costs from memory.** It gave a monthly cost range with no source. I said we need proof; it then fetched official prices (Azure price API, GCP/AWS pages) — GCP came out below its guess (`docs/cost-estimate.md`).
3. **Its own audit trail would have vanished.** The first `deny()` wrote "permission denied" records inside a transaction it then rolled back. It caught this reviewing its code; a test now proves the record survives. Also: outdated library versions from memory, a test with a wrong number, and planning to create our own vulnerable repos when public test repos were the better choice (my suggestion).

**One technology I hadn't used before, and how I learned it**
**PostgreSQL row-level security.** *[confirm or change]* I suggested it after seeing that every team shares one database. I learned it by having AI explain the policies line by line, then reading the tests that prove a Member of one team sees zero rows of another (`tests/integration/rls.test.ts`) and running the queries myself in `psql` with different identities.

**Three questions for the stakeholders before version 2**
1. Should a Manager be able to mark a finding **"accepted risk"**, and who approves it? (Today only code can close a finding.)
2. Should **development-only libraries** rank lower, and how much? (12 of NodeGoat's top 20 are dev tools.)
3. Do your people work in **several teams**, and do you need **private repos** and other package managers? (Both change the data model and access.)

**What I would do with one more week**
Deploy to a cloud once an account is possible (managed PostgreSQL, container service, scheduler, budget alert, IaC); add yarn/pnpm and private-repo support; map GHSA ids to CVEs so flaws without a CVE get exploit data; run the fork end-to-end demo as an automated test; polish the UI. *[confirm]*
