# UI spec — Team Data Hub

> **Status:** draft for approval (17 Dec 2026). Contract between the API (`architecture.md` §2.10) and the pages (Checklist 3.11).
> Agents: build pages exactly from this file; if something you need is missing here, add it here first.
> Mode: **Operate** (people come to finish a task). Scanability and consistency beat decoration.

## 1. Job, audience, outcome

| | |
|---|---|
| **Who** | Engineers (Member), team leads (Manager), one platform owner (Admin), opening it during the work day, usually to answer "what do I fix next?" |
| **Primary task** | Manager: see the team's ranked fix queue and give each item an owner. Member: see "mine", upgrade, press **Fix pushed**. Admin: see health across all orgs and manage people. |
| **Success** | In under 10 seconds a user can say what is #1, **why** (KEV / EPSS / severity), who owns it and whether it's proven fixed. |
| **What's unique** | Every row explains its own rank, and "closed" always shows the commit that proved it. |
| **Anti-goals** | No marketing hero, no decorative illustrations, no dark-pattern alarm red everywhere, no Progress logo or name (palette only — this is not a Progress product). |

## 2. Brand and visual direction (repair tags, light theme)

**Idea.** In a repair shop every broken part gets a condition tag, and the tag comes off only when the fix is inspected. This app does that for packages, so the tag is the brand. It replaced the earlier Progress-tinted palette on 27 Dec 2026, when this became a personal project. Tokens live in `src/app/globals.css`; components in `src/components/ui.tsx`.

| Token | Value | Use |
|---|---|---|
| `--ground` | `#E8EEEE` | Page background |
| `--surface` / `--sunk` | `#FFFFFF` / `#F3F6F6` | Panels and tables / table head and row hover |
| `--line` / `--field` | `#CFDADB` / `#7F969C` | Dividers / borders of inputs and buttons (3:1) |
| `--ink` / `--ink-muted` | `#12303A` / `#51686F` | Text / secondary text |
| `--enamel` | `#0E4A58` | Top bar, sign-in background, primary buttons |
| `--link` | `#0F6478` | Links, focus ring |
| `--red` | `#C9351F` | Tag: exploited now. Also failures and destructive buttons |
| `--yellow` | `#F4B92F` | Tag: high or critical. Also "needs a new owner" |
| `--manila` | `#EEDCAE` | Tag: everything else. Also the logo and the active page marker |
| `--green` | `#2B7F4A` | Tag: proven fixed. Also succeeded and active |
| `--mark` / `--mark-opened` | `#0082A6` / `#C08410` | Chart bars; checked for colour-blind separation |

**Rules that keep it one brand**
1. The tag shape is only for a finding (or a page outside the app, such as sign-in). Never a decoration, a button or a filter.
2. One big tag per page, at the top. Everything below it stays quiet: white panels, no shadows.
3. A tag colour always means the same thing, and the same fact is also written in words. Severity is notches plus a word, not a colour.
4. The queue's columns follow the ranking order (exploited, chance, severity, flaws), so the list explains itself.
5. One typeface, **Archivo**, using its width: condensed for tag numbers and counts, wide for headings, normal for the rest.
6. Motion marks a moment: the big tag settles at the door (sign-in) and when a fix is proven (green tag). Working pages do not animate. Off when reduced motion is set.
7. Sentence case, plain verbs, no icons without words, visible labels on every form field.
8. Repeated row actions use the quiet button; the big tag and forms use the solid ones.

| Element | Rule |
|---|---|
| Type scale | Tag number 112 · page title 28 · tag title 30 to 36 · section 18 · body 15 · table 14 |
| Shape | Panels 6px · buttons and inputs 4px · tags have clipped corners and a punched hole |
| Controls | 36px high at least, 44px on touch screens |
| Width | Content max 1240px. Below 1024px each table row becomes a block with its column names; above it the column names stay in view |
| Accessibility | WCAG AA text contrast, visible focus, keyboard-reachable actions, `aria-live` results, native `<dialog>` for confirmations |

## 3. App shell

```
┌──────────────────────────────────────────────────────────────────────────┐
│ (tag) Team Data Hub   Fix queue  Repos  Dashboard  People  Activity      Priya  [Sign out] │  ← links shown by role
└──────────────────────────────────────────────────────────────────────────┘
  Page title + one-line context ("Payments team · 3 repos · last scan 02:00")
  [content cards]
```

| Nav item | Member | Manager | Admin |
|---|---|---|---|
| Fix queue (home) | ✓ | ✓ | ✓ (team picker) |
| Repos | ✓ read-only | ✓ | ✓ |
| Dashboard | — | Team dashboard | Org summary |
| People (`/users`) | — | Own team | All + Orgs & teams |
| Activity | — | Own team | All |

User menu: name, role badge, team, **Sign out**.

## 4. Pages, contents and buttons

### P1 Sign in (`/signin`) — public
Centred card on canvas: app name, one sentence ("One ranked fix list for your team's npm repos"), dark button **Sign in with Google**. Footer note: "Access is by invitation."

### P2 Not invited (`/not-invited`) — failure case for the video
Card: "You're not invited yet" · "This Google account doesn't have access… Ask your Admin to invite your email address" · **Back to sign in**. No data, no DB row. The email is **not** shown or put in the URL: an uninvited person has no session, and personal data never goes in URLs (changed in step 3.9).

### P3 Fix queue (`/`) — Member, Manager, Admin
1. **Counts** beside the title: open, exploited now, needing a new owner (Manager/Admin) or assigned to me (Member), closed this month. Each links to its filtered list, except exploited now.
2. **Banner** (Manager/Admin) when findings need a new owner.
3. **Big tag:** the first finding, its fix, why it is first, and its owner controls.
4. **Filters:** Open/Closed switch, then drop-downs for whose, severity, repo and dev packages. Every filtered view has its own address.
5. **Table** from rank 2 on: rank tag, package and fix, exploited, chance (EPSS), severity, flaws, owner and actions. The Closed list shows a green tag with the proving commit.

Row actions by role:
- Manager/Admin: **Assign ▾** (people in that repo's team) / **Reassign**.
- Assignee (Member), Manager, Admin: **Fix pushed** → button shows "Rescanning…" → toast: *Closed — proven by commit a1b2c3d* / *Still vulnerable — needs ≥ X* / *Not merged to main yet* / *Scan failed: reason*.
- Click row → **P4**.

### P4 Finding detail (`/findings/[id]`) — side panel on desktop, page on mobile
Header: package@version, repo, status pill, rank reason. Sections: **Flaws** (ID → link to osv.dev, CVE, severity, KEV date, EPSS %, fixed in) · **Fix hint** · **Owner** (assign control for Manager/Admin) · **Timeline** from `activity_log` (opened, assigned, fix pushed, closed with commit SHA link). Closed findings show a green "Proven fixed by commit …" box.

### P5 Repos (`/repos`) — Manager, Admin (Member read-only)
Card **Add repo**: input `https://github.com/owner/repo` + **Add** (Manager/Admin). Inline errors: not a GitHub URL / repo not found or private / lockfile missing or v1 / unsupported (yarn, pnpm).
Table: repo · team (Admin) · last scan (time, ✓/✗, duration) · open findings · **Rescan** (rate-limited, shows "wait 45 s" when limited) · **Remove** (confirm dialog: "Deletes this repo's findings for your team").

### P6 Team dashboard (`/dashboard`) — Manager
- Bar chart A: **open findings by severity**, exploited segment highlighted red; hover = exact count; click bar → fix queue filtered.
- Bar chart B: **open vs closed per week** (last 6 weeks).
- Tiles: median days to close · findings closed this month · scans failed (24 h).

### P7 Org summary (`/dashboard`) — Admin
- Bar chart: **open findings by team** (grouped by org), exploited segment red; click → that team's queue (R-13 aggregate query).
- Table: scan health per org (succeeded / failed last 24 h, p95 scan time — B-02).

### P8 People (`/users`) — Admin (all), Manager (own team)
- **Invite** card: email, display name, role (Manager: Member only), team (Admin: any). Button **Invite** (creates row; no email is sent — invitee just signs in with Google).
- Table: name · email (Admin all; Manager own team; D-34) · role · team · status (invited/active) · last login · actions (Admin: **Change role**, **Move team** → confirm "N open findings will need reassignment").
- Admin-only section **Organisations & teams**: list + **New organisation**, **New team**.

### P9 Activity (`/activity`) — Manager (team), Admin (all)
Reverse-chronological list: time · actor (or "System") · action sentence ("Asha marked jquery@3.4.1 as fix pushed") · link. Filter by action type and date. Paginated 50 per page.

## 5. States every page must handle

| State | Behaviour |
|---|---|
| Loading | Page outline (`(app)/loading.tsx`); a changed filter fades until its list arrives |
| Empty — no repos | "No repos yet" + **Add repo** (Manager) / "Ask your Manager to add a repo" (Member) |
| Empty — no findings | "No known flaws matched in these lockfiles." + small print **"This does not mean the code is safe."** (W4 honesty) |
| Scan running | Button disabled, "Rescanning…", result toast with `aria-live` |
| Scan failed | Red inline banner on the repo with the reason; findings unchanged (D-24) |
| Rate limited (429) | Amber notice "This repo was scanned less than a minute ago — try in N s" |
| Forbidden (403) | Buttons the role can't use are **not rendered**; a direct URL shows "You don't have access to this page" |
| Not found (404 / other team's id) | "Finding not found" (never reveals it exists in another team — RLS) |
| Server error | "This page didn't load", **Try again**, and a reference that matches the server log (`(app)/error.tsx`) |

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
