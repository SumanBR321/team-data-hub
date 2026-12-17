-- 001_schema.sql — the 11 tables (architecture.md §2.2). Runs as hub_owner.
-- Never edit a migration that has been applied; add a new numbered file instead.

CREATE EXTENSION IF NOT EXISTS citext; -- case-insensitive text, used for emails

-- ── Tenancy ───────────────────────────────────────────────────────────────
CREATE TABLE organisations (
  id          serial PRIMARY KEY,
  name        text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE teams (
  id      serial PRIMARY KEY,
  org_id  int  NOT NULL REFERENCES organisations ON DELETE CASCADE,
  name    text NOT NULL,
  UNIQUE (org_id, name)
);

CREATE TABLE users (
  id             serial PRIMARY KEY,
  email          citext NOT NULL UNIQUE,
  name           text,
  role           text NOT NULL CHECK (role IN ('admin', 'manager', 'member')),
  org_id         int REFERENCES organisations,
  team_id        int REFERENCES teams,
  status         text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'disabled')),
  invited_by     int REFERENCES users,
  last_login_at  timestamptz,
  -- Admins own the whole app; everyone else belongs to exactly one org and team (D-14, D-33)
  CHECK (role = 'admin' OR (org_id IS NOT NULL AND team_id IS NOT NULL))
);

CREATE TABLE repos (
  id              serial PRIMARY KEY,
  team_id         int  NOT NULL REFERENCES teams ON DELETE CASCADE,
  owner           text NOT NULL,
  name            text NOT NULL,
  default_branch  text,
  added_by        int REFERENCES users,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, owner, name)
);

-- ── Scans and RAW provider data ───────────────────────────────────────────
CREATE TABLE scan_runs (
  id            serial PRIMARY KEY,
  repo_id       int REFERENCES repos ON DELETE CASCADE, -- NULL = shared refresh (e.g. KEV catalog)
  trigger       text NOT NULL CHECK (trigger IN ('daily', 'manual', 'fix_pushed')),
  triggered_by  int REFERENCES users,
  commit_sha    text,
  status        text NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  error         text,
  started_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  timings_ms    jsonb -- per-stage durations (B-02)
);

-- Provider responses exactly as received (R-02). Identical bodies are stored once.
CREATE TABLE raw_responses (
  id           bigserial PRIMARY KEY,
  provider     text NOT NULL CHECK (provider IN ('github', 'osv', 'kev', 'epss')),
  request_key  text NOT NULL,
  http_status  int  NOT NULL,
  body         jsonb,
  body_sha256  text NOT NULL,
  fetched_at   timestamptz NOT NULL DEFAULT now(),
  scan_run_id  int REFERENCES scan_runs ON DELETE SET NULL,
  UNIQUE (provider, request_key, body_sha256)
);

-- ── PROCESSED data (derived from raw_responses) ───────────────────────────
CREATE TABLE dependencies (
  id           bigserial PRIMARY KEY,
  repo_id      int  NOT NULL REFERENCES repos ON DELETE CASCADE,
  name         text NOT NULL,
  version      text NOT NULL,
  is_dev       boolean NOT NULL,
  scan_run_id  int NOT NULL REFERENCES scan_runs ON DELETE CASCADE,
  UNIQUE (repo_id, name, version)
);

-- Public flaw data, shared by every team
CREATE TABLE vulnerabilities (
  id               text PRIMARY KEY, -- OSV id, e.g. GHSA-jpcq-cgw6-v4j6
  cve_id           text,
  summary          text,
  severity         text,
  severity_rank    smallint NOT NULL, -- CRITICAL=4 HIGH=3 MODERATE=2 LOW=1 UNKNOWN=0
  in_kev           boolean NOT NULL DEFAULT false,
  kev_date_added   date,
  epss             numeric(6,5),
  epss_percentile  numeric(6,5),
  epss_date        date,
  osv_modified     timestamptz NOT NULL,
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- One finding = one vulnerable package@version in one repo (D-13)
CREATE TABLE findings (
  id                   serial PRIMARY KEY,
  repo_id              int  NOT NULL REFERENCES repos ON DELETE CASCADE,
  package              text NOT NULL,
  version              text NOT NULL,
  is_dev               boolean NOT NULL DEFAULT false,
  status               text NOT NULL CHECK (status IN ('open', 'closed')),
  in_kev               boolean,
  max_epss             numeric(6,5),
  max_severity_rank    smallint,
  flaw_count           int,
  rank_reason          text NOT NULL,
  fix_hint             text,
  assignee_id          int REFERENCES users,
  assigned_by          int REFERENCES users,
  assigned_at          timestamptz,
  needs_reassignment   boolean NOT NULL DEFAULT false,
  fix_pushed_at        timestamptz,
  opened_at            timestamptz NOT NULL DEFAULT now(),
  opened_by_scan_id    int REFERENCES scan_runs ON DELETE SET NULL,
  closed_at            timestamptz,
  closed_by_scan_id    int REFERENCES scan_runs ON DELETE SET NULL,
  close_reason         text CHECK (close_reason IN ('upgraded_or_removed', 'advisory_changed')),
  evidence_commit_sha  text
);

CREATE TABLE finding_vulnerabilities (
  finding_id        int  NOT NULL REFERENCES findings ON DELETE CASCADE,
  vulnerability_id  text NOT NULL REFERENCES vulnerabilities,
  fixed_version     text,
  PRIMARY KEY (finding_id, vulnerability_id)
);

-- ── AUDIT: who did what (D-26) ────────────────────────────────────────────
CREATE TABLE activity_log (
  id           bigserial PRIMARY KEY,
  at           timestamptz NOT NULL DEFAULT now(),
  actor_id     int REFERENCES users, -- NULL = system (daily job)
  action       text NOT NULL,
  entity_type  text,
  entity_id    text,
  org_id       int,
  team_id      int,
  details      jsonb
);

-- ── Indexes (R-14, architecture.md §2.3) ──────────────────────────────────
CREATE UNIQUE INDEX findings_one_open_per_package ON findings (repo_id, package, version) WHERE status = 'open';
CREATE INDEX findings_open_by_repo        ON findings (repo_id)     WHERE status = 'open';
CREATE INDEX findings_open_by_assignee    ON findings (assignee_id) WHERE status = 'open';
CREATE INDEX findings_needs_reassignment  ON findings (repo_id)     WHERE needs_reassignment;
CREATE INDEX repos_by_team                ON repos (team_id);
CREATE INDEX users_by_team                ON users (team_id);
CREATE INDEX scan_runs_latest_by_repo     ON scan_runs (repo_id, started_at DESC);
CREATE INDEX vulnerabilities_by_cve       ON vulnerabilities (cve_id);
CREATE INDEX raw_latest_by_key            ON raw_responses (provider, request_key, fetched_at DESC);
CREATE INDEX activity_by_team             ON activity_log (team_id, at DESC);
CREATE INDEX activity_by_org              ON activity_log (org_id, at DESC);
