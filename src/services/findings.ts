import { z } from "zod";
import { asUser } from "@/lib/db";
import type { AppUser } from "@/lib/identity";
import { scanRepo, type ScanResult } from "@/pipeline/scanRepo";
import { badRequest, deny, logActivity, notFound } from "./errors";
import { can } from "./permissions";

// Fix queue, finding detail, assign, "Fix pushed" (docs/ui-spec.md P3/P4). Every query runs as the user,
// so row-level security limits it to their team (Admin: all) before any role check happens.

export const FindingFilters = z.object({
  filter: z.enum(["mine", "needs_reassignment"]).optional(),
  repo: z.coerce.number().int().positive().optional(),
  severity: z.enum(["critical", "high", "moderate", "low", "unknown"]).optional(),
  status: z.enum(["open", "closed"]).default("open"),
  hide_dev: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  team: z.coerce.number().int().positive().optional(), // Admin's team picker; RLS ignores it for others
});
export type FindingFilters = z.infer<typeof FindingFilters>;

const SEVERITY_RANK = { critical: 4, high: 3, moderate: 2, low: 1, unknown: 0 } as const;

// Same order as the scanner's ranking (exploited → EPSS → severity → flaws, then name).
const RANK_ORDER = "f.in_kev DESC, f.max_epss DESC NULLS LAST, f.max_severity_rank DESC, f.flaw_count DESC, f.package, f.version";

export async function listFindings(user: AppUser, filters: FindingFilters) {
  const where = ["f.status = $1"];
  const args: unknown[] = [filters.status];
  const add = (sql: string, value: unknown) => {
    args.push(value);
    where.push(sql.replace("?", `$${args.length}`));
  };
  if (filters.filter === "mine") add("f.assignee_id = ?", user.id);
  if (filters.filter === "needs_reassignment") where.push("f.needs_reassignment");
  if (filters.repo) add("f.repo_id = ?", filters.repo);
  if (filters.severity) add("f.max_severity_rank = ?", SEVERITY_RANK[filters.severity]);
  if (filters.hide_dev) where.push("NOT f.is_dev");
  if (filters.team) add("r.team_id = ?", filters.team);

  return asUser(user, async (tx) =>
    (await tx.query(
      `SELECT f.id, f.package, f.version, f.is_dev, f.status, f.in_kev, f.max_epss::float AS max_epss, f.max_severity_rank,
              f.flaw_count, f.rank_reason, f.fix_hint, f.needs_reassignment, f.fix_pushed_at, f.opened_at, f.closed_at,
              f.close_reason, f.evidence_commit_sha, r.id AS repo_id, r.owner || '/' || r.name AS repo, r.team_id,
              f.assignee_id, u.name AS assignee_name
       FROM findings f JOIN repos r ON r.id = f.repo_id LEFT JOIN users u ON u.id = f.assignee_id
       WHERE ${where.join(" AND ")} ORDER BY ${RANK_ORDER} LIMIT 500`,
      args,
    )).rows,
  );
}

// One finding with its flaws and its timeline. Another team's id behaves exactly like a missing id (E8).
export async function getFinding(user: AppUser, id: number) {
  return asUser(user, async (tx) => {
    const finding = (await tx.query(
      `SELECT f.*, f.max_epss::float AS max_epss, r.owner || '/' || r.name AS repo, r.team_id, u.name AS assignee_name
       FROM findings f JOIN repos r ON r.id = f.repo_id LEFT JOIN users u ON u.id = f.assignee_id WHERE f.id = $1`,
      [id],
    )).rows[0];
    if (!finding) throw notFound("Finding");
    const flaws = (await tx.query(
      `SELECT v.id, v.cve_id, v.summary, v.severity, v.in_kev, v.kev_date_added, v.epss::float AS epss, fv.fixed_version
       FROM finding_vulnerabilities fv JOIN vulnerabilities v ON v.id = fv.vulnerability_id
       WHERE fv.finding_id = $1 ORDER BY v.in_kev DESC, v.epss DESC NULLS LAST, v.severity_rank DESC`,
      [id],
    )).rows;
    const timeline = (await tx.query(
      `SELECT a.at, a.action, a.details, coalesce(u.name, 'System') AS actor
       FROM activity_log a LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.entity_type = 'finding' AND a.entity_id = $1 ORDER BY a.at`,
      [String(id)],
    )).rows;
    return { ...finding, flaws, timeline };
  });
}

// Give a finding an owner. The new owner must belong to the team that owns the repo (D-22).
export async function assignFinding(user: AppUser, id: number, assigneeId: number) {
  return asUser(user, async (tx) => {
    const f = (await tx.query("SELECT f.id, r.team_id, t.org_id FROM findings f JOIN repos r ON r.id = f.repo_id JOIN teams t ON t.id = r.team_id WHERE f.id = $1 AND f.status = 'open'", [id])).rows[0];
    if (!f) throw notFound("Open finding");
    if (!can(user, "finding.assign", { teamId: f.team_id })) await deny(user, "finding.assign", { type: "finding", id, teamId: f.team_id });
    const assignee = (await tx.query("SELECT id, name FROM users WHERE id = $1 AND team_id = $2 AND status <> 'disabled'", [assigneeId, f.team_id])).rows[0];
    if (!assignee) throw badRequest("The new owner must be an active person in this repo's team");
    await tx.query("UPDATE findings SET assignee_id = $2, assigned_by = $3, assigned_at = now(), needs_reassignment = false WHERE id = $1", [id, assigneeId, user.id]);
    await logActivity(tx, user, "finding.assigned", { type: "finding", id }, { orgId: f.org_id, teamId: f.team_id }, { assignee_id: assigneeId, assignee_name: assignee.name });
    return { id, assigneeId, assigneeName: assignee.name };
  });
}

export type FixPushedOutcome =
  | { outcome: "closed"; evidenceCommitSha: string }
  | { outcome: "still_vulnerable"; newVersion: string; fixHint: string }
  | { outcome: "not_merged"; message: string }
  | { outcome: "failed"; error: string };

// What to tell the person after the re-check (docs/ui-spec.md P3 toasts). Pure, so it's unit-tested.
export function fixPushedOutcome(findingId: number, scan: ScanResult): FixPushedOutcome {
  if (scan.status === "failed") return { outcome: "failed", error: scan.error };
  const closed = scan.plan.close.find((c) => c.id === findingId);
  if (!closed) return { outcome: "not_merged", message: "The default branch still has the vulnerable version — is the fix merged?" };
  const still = scan.plan.stillVulnerable.find((s) => s.closedId === findingId);
  if (still) return { outcome: "still_vulnerable", newVersion: still.newVersion, fixHint: still.fixHint };
  return { outcome: "closed", evidenceCommitSha: scan.commitSha };
}

// "Fix pushed — re-check now": records the claim, then scans the repo for real. Only the scan can close it (D-24, D-38).
export async function fixPushed(user: AppUser, id: number): Promise<FixPushedOutcome> {
  const f = await asUser(user, async (tx) => {
    const row = (await tx.query("SELECT f.id, f.repo_id, f.assignee_id, r.team_id, t.org_id FROM findings f JOIN repos r ON r.id = f.repo_id JOIN teams t ON t.id = r.team_id WHERE f.id = $1 AND f.status = 'open'", [id])).rows[0];
    if (!row) throw notFound("Open finding");
    if (!can(user, "finding.fix_pushed", { teamId: row.team_id, assigneeId: row.assignee_id })) {
      await deny(user, "finding.fix_pushed", { type: "finding", id, teamId: row.team_id });
    }
    await tx.query("UPDATE findings SET fix_pushed_at = now() WHERE id = $1", [id]);
    await logActivity(tx, user, "finding.fix_pushed", { type: "finding", id }, { orgId: row.org_id, teamId: row.team_id });
    return row;
  });
  return fixPushedOutcome(id, await scanRepo(f.repo_id, "fix_pushed", user.id));
}
