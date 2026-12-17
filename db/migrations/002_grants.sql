-- 002_grants.sql — what each database account may do (architecture.md §2.1). Runs as hub_owner.
-- hub_app = web requests (row-level security enforced), hub_job = pipeline (bypasses RLS).
-- The roles themselves are created by scripts/db-setup.ts (needs the superuser once).

GRANT USAGE ON SCHEMA public TO hub_app, hub_job;

-- Web app: team tables (RLS in 003 decides which rows), read-only public flaw data,
-- append-only activity log, and NO access to raw provider data.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  organisations, teams, users, repos, scan_runs, dependencies, findings, finding_vulnerabilities
  TO hub_app;
GRANT SELECT ON vulnerabilities TO hub_app;
GRANT SELECT, INSERT ON activity_log TO hub_app;   -- no UPDATE/DELETE: history can't be rewritten
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO hub_app;

-- Pipeline job: everything it needs to collect, store and process; activity log append-only too.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  organisations, teams, users, repos, scan_runs, raw_responses, dependencies,
  vulnerabilities, findings, finding_vulnerabilities
  TO hub_job;
GRANT SELECT, INSERT ON activity_log TO hub_job;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO hub_job;
