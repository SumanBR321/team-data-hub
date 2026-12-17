-- 003_rls.sql — row-level security (D-23, architecture.md §2.4). Runs as hub_owner.
-- Every web request sets, inside its transaction:
--   app.user_id, app.role, app.team_id, app.org_id   (set_config(..., true) = local to the transaction)
-- Missing context → the functions return NULL → no rows match (fails closed).

CREATE FUNCTION app_role() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.role', true), '') $$;
CREATE FUNCTION app_team_id() RETURNS int
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.team_id', true), '')::int $$;
CREATE FUNCTION app_org_id() RETURNS int
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.org_id', true), '')::int $$;
CREATE FUNCTION app_is_admin() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT coalesce(app_role() = 'admin', false) $$;

ALTER TABLE organisations            ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE users                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE repos                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_runs                ENABLE ROW LEVEL SECURITY;
ALTER TABLE dependencies             ENABLE ROW LEVEL SECURITY;
ALTER TABLE findings                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE finding_vulnerabilities  ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log             ENABLE ROW LEVEL SECURITY;

-- Organisation and team: your own, or all for an Admin
CREATE POLICY org_scope ON organisations FOR ALL TO hub_app
  USING (app_is_admin() OR id = app_org_id())
  WITH CHECK (app_is_admin());
CREATE POLICY team_scope ON teams FOR ALL TO hub_app
  USING (app_is_admin() OR id = app_team_id())
  WITH CHECK (app_is_admin());

-- People: your own team, or all for an Admin
CREATE POLICY user_scope ON users FOR ALL TO hub_app
  USING (app_is_admin() OR team_id = app_team_id())
  WITH CHECK (app_is_admin() OR team_id = app_team_id());

-- Repos: your own team, or all for an Admin
CREATE POLICY repo_scope ON repos FOR ALL TO hub_app
  USING (app_is_admin() OR team_id = app_team_id())
  WITH CHECK (app_is_admin() OR team_id = app_team_id());

-- Everything hanging off a repo: visible only if the repo is visible
-- (the sub-select on repos is itself filtered by repo_scope)
CREATE POLICY scan_scope ON scan_runs FOR ALL TO hub_app
  USING (app_is_admin() OR repo_id IN (SELECT id FROM repos))
  WITH CHECK (app_is_admin() OR repo_id IN (SELECT id FROM repos));
CREATE POLICY dependency_scope ON dependencies FOR ALL TO hub_app
  USING (app_is_admin() OR repo_id IN (SELECT id FROM repos))
  WITH CHECK (app_is_admin() OR repo_id IN (SELECT id FROM repos));
CREATE POLICY finding_scope ON findings FOR ALL TO hub_app
  USING (app_is_admin() OR repo_id IN (SELECT id FROM repos))
  WITH CHECK (app_is_admin() OR repo_id IN (SELECT id FROM repos));
CREATE POLICY finding_vuln_scope ON finding_vulnerabilities FOR ALL TO hub_app
  USING (finding_id IN (SELECT id FROM findings))
  WITH CHECK (finding_id IN (SELECT id FROM findings));

-- Activity: read your team's (Admin: all); anyone may append; nobody may edit (see 002 grants)
CREATE POLICY activity_read ON activity_log FOR SELECT TO hub_app
  USING (app_is_admin() OR team_id = app_team_id());
CREATE POLICY activity_append ON activity_log FOR INSERT TO hub_app
  WITH CHECK (true);
