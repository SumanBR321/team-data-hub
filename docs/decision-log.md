# Decision Log — Team Data Hub

> Submission deliverable **S-04**. Records the questions asked, assumptions made, main trade-offs,
> and how each choice keeps the system manageable for **one developer**. Update it as you go (W-09).

## 1. Questions asked to stakeholders

| ID | Date sent | Question | Why it matters | Status | Answer / fallback assumption |
|----|-----------|----------|----------------|--------|------------------------------|
| Q-01 | | _to be drafted after the project idea is fixed_ | | Not sent | |

Status values: `Not sent` · `Sent — awaiting` · `Answered` · `No reply → assumed (see A-xx)`

## 2. Assumptions

| ID | Date | Assumption | Reason | Risk if wrong |
|----|------|------------|--------|---------------|
| A-01 | 17 Dec 2026 | Submission deadline is 20 Dec 2026 EOD IST | Developer's stated deadline | Late submission |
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

## 4. How the design stays manageable for one developer

_To be filled after architecture is approved (managed services, number of moving parts, deploy and rollback, monitoring)._
