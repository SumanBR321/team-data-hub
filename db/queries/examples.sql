-- Example queries (R-13). Practise writing these by hand for the interview.
-- Run as hub_owner:  psql "$DATABASE_URL_OWNER" -f db/queries/examples.sql

-- 1. JOIN: every person with their team and organisation (admins have no team)
SELECT u.name, u.role, t.name AS team, o.name AS organisation
FROM users u
LEFT JOIN teams t         ON t.id = u.team_id
LEFT JOIN organisations o ON o.id = u.org_id
ORDER BY o.name, t.name, u.role;

-- 2. AGGREGATE: how many people per team, by role
SELECT t.name AS team,
       count(*) FILTER (WHERE u.role = 'manager') AS managers,
       count(*) FILTER (WHERE u.role = 'member')  AS members
FROM teams t
LEFT JOIN users u ON u.team_id = t.id
GROUP BY t.name
ORDER BY t.name;

-- 3. AGGREGATE across 3 tables: open findings per team, exploited ones counted separately
--    (empty until the first scan, step 3.8)
SELECT t.name AS team,
       count(f.id)                          AS open_findings,
       count(f.id) FILTER (WHERE f.in_kev)  AS actively_exploited
FROM teams t
LEFT JOIN repos r    ON r.team_id = t.id
LEFT JOIN findings f ON f.repo_id = r.id AND f.status = 'open'
GROUP BY t.name
ORDER BY open_findings DESC;

-- 4. The fix queue for one team, in rank order (exploited → EPSS → severity → flaw count)
SELECT f.package || '@' || f.version AS package, r.owner || '/' || r.name AS repo, f.rank_reason
FROM findings f
JOIN repos r ON r.id = f.repo_id
JOIN teams t ON t.id = r.team_id
WHERE t.name = 'Payments' AND f.status = 'open'
ORDER BY f.in_kev DESC, f.max_epss DESC NULLS LAST, f.max_severity_rank DESC, f.flaw_count DESC, f.package, f.version;

-- 5. Scan health in the last 24 hours (operations, S-09)
SELECT status, count(*) FROM scan_runs
WHERE started_at > now() - interval '24 hours'
GROUP BY status;
