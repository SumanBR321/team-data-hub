# AI Working Log (raw notes → condensed into the 1-page Part C reflection, S-10)

> Add entries as they happen (W-09). The final Part C must be **≤ 1 page**.

## Entries

| Date | Tool | What I asked (instruction) | What it did | Useful / Wrong? | How I verified / caught it |
|------|------|----------------------------|-------------|-----------------|----------------------------|
| 17 Dec 2026 | Claude Code (Opus) | Act as a senior PM, use a "grill-me" questioning method, don't assume; produce requirements + tracking checklist from the brief | Asked clarifying questions in rounds, then wrote `requirements.md`, `Checklist.md`, decision log | Useful | Reviewed each requirement against the brief's Part A / Part C / "What to submit"; it also spotted that `.gitignore` excluded all `.md` files |

| 17 Dec 2026 | Claude Code | Check the proposal's data sources with real API calls | Found that "KEV rarely matches npm" (stated in the proposal) is wrong: 7+ npm packages are KEV-listed (jquery, next, vite, mongo-express, systeminformation…) | **Candidate for C-02 (AI was wrong)** if the proposal text was AI-written | Live calls to OSV + KEV catalog, see `docs/data-feasibility.md` |

## Part C draft sections
- **C-01 Three most useful things AI did (+ instructions):**
- **C-02 ≥ 2 times AI was wrong/misleading (+ how caught):**
- **C-03 One new technology and how I learned it:**
- **C-04 Three stakeholder questions before v2:**
- **C-05 What I'd do with one more week:**
