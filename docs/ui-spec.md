# UI spec — Team Data Hub

> **Status:** draft for approval (17 Dec 2026). Contract between the API (`architecture.md` §2.10) and the pages (Checklist 3.11).
> Agents: build pages exactly from this file; if something you need is missing here, add it here first.
> Mode: **Operate** (people come to finish a task). Scanability and consistency beat decoration.

## 1. Job, audience, outcome

| | |
|---|---|
| **Who** | Engineers (Member), team leads (Manager), one platform owner (Admin), opening it during the work day, usually to answer "what do I fix next?" |
| **Primary task** | Manager: see the team's ranked fix queue and give each item an owner. Member: see "mine", upgrade, press **Fix pushed — re-check**. Admin: see health across all orgs and manage people. |
| **Success** | In under 10 seconds a user can say what is #1, **why** (KEV / EPSS / severity), who owns it and whether it's proven fixed. |
| **What's unique** | Every row explains its own rank, and "closed" always shows the commit that proved it. |
| **Anti-goals** | No marketing hero, no decorative illustrations, no dark-pattern alarm red everywhere, no Progress logo or name (palette only — this is not a Progress product). |

## 2. Visual direction (light, Progress-tinted)

Reference: clean light SaaS (soft grey canvas, white rounded cards, one strong blue action, near-black secondary button). Palette taken from the progress.com palette file supplied by the developer.

| Token | Value | Use |
|---|---|---|
| `--canvas` | `#F4F7FD` (ghostwhite-100) | Page background |
| `--surface` | `#FFFFFF` | Cards, tables, top bar |
| `--surface-tint` | `#EEF5FF` (aliceblue) | Selected row, active filter chip, hover |
| `--border` | `#E2E6F1` (ghostwhite-200) | Hairlines, card borders |
| `--ink` | `#1B2C53` (midnightblue) | Headings, primary text |
| `--ink-muted` | `#636A74` (dimgray-300) | Secondary text, table meta |
| `--primary` | `#054BFF` (royalblue, brand) | Primary buttons, links, focus ring, chart bars |
| `--primary-hover` | `#0037CB` (blue-100) | Hover/pressed |
| `--dark-button` | `#111111` (black-200) | Secondary strong button (e.g. "Sign in with Google") |
| `--accent` | `#5CE500` (lawngreen, brand) | Tiny accents only: logo dot, "proven fixed" tick |
| `--danger` | `#EB0249` (crimson-100) | **KEV / actively exploited** badge, destructive actions, errors |
| `--warning` | `#F3AF23` (goldenrod-100) | HIGH severity, rate-limit notices |
| `--success` | `#01AB59` (mediumseagreen-300) | Closed / scan succeeded |
| `--info` | `#11A2D1` (deepskyblue-100) | EPSS badge |
| `--neutral-badge` | `#E5E5E5` / text `#5B5B5B` | "dev" badge, LOW / UNKNOWN |

Colour encodes meaning only: red = exploited/danger, amber = high, green = proven fixed, blue = action/EPSS. Every badge also carries **text** (never colour alone).

| Element | Rule |
|---|---|
| Font | **Inter** via `next/font` (self-hosted, no external call); `tabular-nums` in tables |
| Type scale | Page title 24/600 · section 18/600 · body 14/400 · table 14/400 · meta 12/400 |
| Radius | Cards 12px · buttons/inputs 8px · badges full pill |
| Spacing | 4px grid; cards 20–24px padding; table rows 44px |
| Shadow | One soft shadow on cards (`0 1px 2px rgba(17,17,17,.06)`), none elsewhere |
| Icons | Lucide (outline), 16px, always with a label |
| Width | Content max 1200px, centred; works down to 1024px; below 768px tables become stacked cards (assessors may open on a laptop, not phone-first) |
| Motion | 150ms ease on hover/focus; skeleton shimmer only while loading; respects reduced-motion |
| Accessibility | WCAG AA contrast (all token pairs above pass on white/canvas except `--accent`, which is never used for text), visible focus ring, keyboard-reachable actions, `aria-live` for scan results |

**UI toolkit (open — U-01):** (a) Tailwind CSS + a handful of own components (Button, Badge, Card, Table, Dialog, Toast) — recommended: small, every line explainable; (b) Tailwind + shadcn/ui (copies ~15 ready components into the repo — faster, more code to understand).

## 3. App shell

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ● Team Data Hub   Fix queue  Repos  Dashboard  Users  Activity   [Priya · Manager ▾] │  ← links shown by role
└──────────────────────────────────────────────────────────────────────────┘
  Page title + one-line context ("Payments team · 3 repos · last scan 02:00")
  [content cards]
```

| Nav item | Member | Manager | Admin |
|---|---|---|---|
| Fix queue (home) | ✓ | ✓ | ✓ (team picker) |
| Repos | ✓ read-only | ✓ | ✓ |
| Dashboard | — | Team dashboard | Org summary |
| Users | — | Own team | All + Orgs & teams |
| Activity | — | Own team | All |

User menu: name, role badge, team, **Sign out**.

## 4. Pages, contents and buttons

### P1 Sign in (`/signin`) — public
Centred card on canvas: app name, one sentence ("One ranked fix list for your team's npm repos"), dark button **Sign in with Google**. Footer note: "Access is by invitation."

### P2 Not invited (`/not-invited`) — failure case for the video
Card: "You're not invited yet" · "This Google account doesn't have access… Ask your Admin to invite your email address" · **Back to sign in**. No data, no DB row. The email is **not** shown or put in the URL: an uninvited person has no session, and personal data never goes in URLs (changed in step 3.9).

### P3 Fix queue (`/`) — Member, Manager, Admin
1. **Summary strip** (4 small cards, each clickable = filter): Open · Actively exploited · Needs reassignment (Manager/Admin) · Assigned to me (Member).
2. **Banner** (Manager): "3 findings need reassignment" → filter.
3. **Filter bar:** chips `Mine` · `Needs reassignment` · `Hide dev` · repo select · severity select · status (Open / Closed).
4. **Table** (ranked):

| # | Package@version | Repo | Why it ranks here | Fix | Owner | Action |
|---|---|---|---|---|---|---|
| 1 | jquery@2.2.4 | nodejs-goof | `EXPLOITED` `EPSS 99%` `MODERATE` · 4 flaws | Upgrade to ≥ 3.5.0 | Asha | see below |

Row actions by role:
- Manager/Admin: **Assign ▾** (people in that repo's team) / **Reassign**.
- Assignee (Member), Manager, Admin: **Fix pushed — re-check** → button shows "Checking… " → toast: *Closed — proven by commit a1b2c3d* / *Still vulnerable — needs ≥ X* / *Not merged to main yet* / *Scan failed: reason*.
- Click row → **P4**.

### P4 Finding detail (`/findings/[id]`) — side panel on desktop, page on mobile
Header: package@version, repo, status pill, rank reason. Sections: **Flaws** (ID → link to osv.dev, CVE, severity, KEV date, EPSS %, fixed in) · **Fix hint** · **Owner** (assign control for Manager/Admin) · **Timeline** from `activity_log` (opened, assigned, fix pushed, closed with commit SHA link). Closed findings show a green "Proven fixed by commit …" box.

### P5 Repos (`/repos`) — Manager, Admin (Member read-only)
Card **Add repo**: input `https://github.com/owner/repo` + **Add** (Manager/Admin). Inline errors: not a GitHub URL / repo not found or private / lockfile missing or v1 / unsupported (yarn, pnpm).
Table: repo · team (Admin) · last scan (time, ✓/✗, duration) · open findings · **Refresh** (rate-limited, shows "wait 45 s" when limited) · **Remove** (confirm dialog: "Deletes this repo's findings for your team").

### P6 Team dashboard (`/dashboard`) — Manager
- Bar chart A: **open findings by severity**, exploited segment highlighted red; hover = exact count; click bar → fix queue filtered.
- Bar chart B: **open vs closed per week** (last 6 weeks).
- Tiles: median days to close · findings closed this month · scans failed (24 h).

### P7 Org summary (`/dashboard`) — Admin
- Bar chart: **open findings by team** (grouped by org), exploited segment red; click → that team's queue (R-13 aggregate query).
- Table: scan health per org (succeeded / failed last 24 h, p95 scan time — B-02).

### P8 Users (`/users`) — Admin (all), Manager (own team)
- **Invite** card: email, display name, role (Manager: Member only), team (Admin: any). Button **Send invite** (creates row; no email is sent — invitee just signs in with Google).
- Table: name · email (Admin all; Manager own team; D-34) · role · team · status (invited/active) · last login · actions (Admin: **Change role**, **Move team** → confirm "N open findings will need reassignment").
- Admin-only section **Organisations & teams**: list + **New organisation**, **New team**.

### P9 Activity (`/activity`) — Manager (team), Admin (all)
Reverse-chronological list: time · actor (or "System") · action sentence ("Asha marked jquery@3.4.1 as fix pushed") · link. Filter by action type and date. Paginated 50 per page.

## 5. States every page must handle

| State | Behaviour |
|---|---|
| Loading | Skeleton rows/cards (no spinners on whole page) |
| Empty — no repos | "No repos yet" + **Add repo** (Manager) / "Ask your Manager to add a repo" (Member) |
| Empty — no findings | "No known flaws matched in these lockfiles." + small print **"This does not mean the code is safe."** (W4 honesty) |
| Scan running | Button disabled, "Checking…", result toast with `aria-live` |
| Scan failed | Red inline banner on the repo with the reason; findings unchanged (D-24) |
| Rate limited (429) | Amber notice "This repo was scanned less than a minute ago — try in N s" |
| Forbidden (403) | Buttons the role can't use are **not rendered**; a direct URL shows "You don't have access to this page" |
| Not found (404 / other team's id) | "Finding not found" (never reveals it exists in another team — RLS) |
| Server error | "Something went wrong (ref: request_id)" — the id matches the cloud log line |

## 6. UI ↔ API cross-check

| Page needs | Route in architecture §2.10 | Status |
|---|---|---|
| Fix queue list + filters | `GET /api/findings?filter=` | ✅ add `repo`, `severity`, `status`, `hide_dev` params |
| Finding detail + timeline | `GET /api/findings/:id` | ✅ include flaws + activity |
| Assign dropdown (team people) | `GET /api/users?team_id=` | ✅ |
| Fix pushed | `POST /api/findings/:id/fix-pushed` | ✅ must return outcome: `closed` / `still_vulnerable` / `not_merged` / `failed` |
| Summary strip counts, team dashboard | — | ❌ **add `GET /api/stats/team`** |
| Org summary | — | ❌ **add `GET /api/stats/org`** (Admin) |
| Team/org pickers in Users | `POST /api/orgs`, `POST /api/teams` only | ❌ **add `GET /api/orgs`, `GET /api/teams`** |
| Deactivate a user who left | — | ❓ **open U-02**: not in the permission matrix yet |

## 7. Open decisions

- **U-01** UI toolkit: (a) Tailwind + own small components (recommended) · (b) Tailwind + shadcn/ui.
- **U-02** Should the Admin be able to **deactivate** a user (e.g. someone leaves)? Recommended: yes — `status='disabled'`, sign-in denied, open findings → needs reassignment (same rule as D-25).
