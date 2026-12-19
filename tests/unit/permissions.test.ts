import { describe, expect, it } from "vitest";
import type { AppUser } from "@/lib/identity";
import type { ScanResult } from "@/pipeline/scanRepo";
import { fixPushedOutcome } from "@/services/findings";
import { can, wouldRemoveLastAdmin, type Action } from "@/services/permissions";

// Role separation (S-05, R-08): the permission matrix of architecture.md §2.6, rule by rule.
const PAYMENTS = 1;
const PLATFORM = 2;
const admin: AppUser = { id: 1, role: "admin", orgId: null, teamId: null };
const manager: AppUser = { id: 2, role: "manager", orgId: 1, teamId: PAYMENTS };
const member: AppUser = { id: 3, role: "member", orgId: 1, teamId: PAYMENTS };

describe("can() — what each role may do", () => {
  const teamActions: Action[] = ["finding.assign", "repo.add", "repo.remove", "repo.scan", "user.view_emails", "activity.view", "stats.team"];

  it.each(teamActions)("%s: Admin anywhere, Manager in own team only, Member never", (action) => {
    expect(can(admin, action, { teamId: PLATFORM })).toBe(true);
    expect(can(manager, action, { teamId: PAYMENTS })).toBe(true);
    expect(can(manager, action, { teamId: PLATFORM })).toBe(false);
    expect(can(member, action, { teamId: PAYMENTS })).toBe(false);
  });

  it("fix pushed: a Member only on findings assigned to them (E9-style)", () => {
    expect(can(member, "finding.fix_pushed", { teamId: PAYMENTS, assigneeId: member.id })).toBe(true);
    expect(can(member, "finding.fix_pushed", { teamId: PAYMENTS, assigneeId: 99 })).toBe(false);
    expect(can(member, "finding.fix_pushed", { teamId: PAYMENTS, assigneeId: null })).toBe(false);
    expect(can(manager, "finding.fix_pushed", { teamId: PAYMENTS, assigneeId: 99 })).toBe(true);
  });

  it("invite: Manager may invite Members into own team, never Managers or Admins (E9)", () => {
    expect(can(manager, "user.invite", { teamId: PAYMENTS, inviteRole: "member" })).toBe(true);
    expect(can(manager, "user.invite", { teamId: PAYMENTS, inviteRole: "manager" })).toBe(false);
    expect(can(manager, "user.invite", { teamId: PAYMENTS, inviteRole: "admin" })).toBe(false);
    expect(can(manager, "user.invite", { teamId: PLATFORM, inviteRole: "member" })).toBe(false);
    expect(can(member, "user.invite", { teamId: PAYMENTS, inviteRole: "member" })).toBe(false);
    expect(can(admin, "user.invite", { teamId: PLATFORM, inviteRole: "manager" })).toBe(true);
  });

  it.each<Action>(["user.change", "org.create", "team.create", "stats.org"])("%s: Admin only", (action) => {
    expect(can(admin, action)).toBe(true);
    expect(can(manager, action, { teamId: PAYMENTS })).toBe(false);
    expect(can(member, action, { teamId: PAYMENTS })).toBe(false);
  });

  it("nobody can close a finding by hand, not even an Admin (D-24)", () => {
    expect([can(admin, "finding.close"), can(manager, "finding.close", { teamId: PAYMENTS })]).toEqual([false, false]);
  });

  it("a Manager with no team (bad data) can do nothing team-scoped", () => {
    const noTeam: AppUser = { id: 9, role: "manager", orgId: 1, teamId: null };
    expect(can(noTeam, "repo.add", { teamId: null })).toBe(false);
  });
});

describe("wouldRemoveLastAdmin", () => {
  it("blocks demoting or disabling the only active Admin", () => {
    expect(wouldRemoveLastAdmin({ role: "admin", status: "active" }, { role: "member" }, 0)).toBe(true);
    expect(wouldRemoveLastAdmin({ role: "admin", status: "active" }, { status: "disabled" }, 0)).toBe(true);
  });
  it("allows it when another active Admin remains, and ignores non-admins", () => {
    expect(wouldRemoveLastAdmin({ role: "admin", status: "active" }, { role: "member" }, 1)).toBe(false);
    expect(wouldRemoveLastAdmin({ role: "member", status: "active" }, { status: "disabled" }, 0)).toBe(false);
  });
});


describe("fixPushedOutcome — what the person is told after 'Fix pushed'", () => {
  const ok = (plan: Partial<Extract<ScanResult, { status: "succeeded" }>["plan"]>): ScanResult => ({
    status: "succeeded", scanRunId: 1, commitSha: "a".repeat(40), findings: 0, timingsMs: {},
    plan: { open: [], update: [], close: [], stillVulnerable: [], ...plan },
  });
  it("closed with the commit as proof", () => {
    expect(fixPushedOutcome(7, ok({ close: [{ id: 7, reason: "upgraded_or_removed" }] }))).toEqual({ outcome: "closed", evidenceCommitSha: "a".repeat(40) });
  });
  it("still vulnerable after a partial upgrade (E13)", () => {
    expect(fixPushedOutcome(7, ok({ close: [{ id: 7, reason: "upgraded_or_removed" }], stillVulnerable: [{ closedId: 7, package: "lodash", newVersion: "4.17.10", fixHint: "Upgrade to ≥ 4.17.21" }] })))
      .toEqual({ outcome: "still_vulnerable", newVersion: "4.17.10", fixHint: "Upgrade to ≥ 4.17.21" });
  });
  it("not merged: the default branch still has the old version (E14)", () => {
    expect(fixPushedOutcome(7, ok({}))).toMatchObject({ outcome: "not_merged" });
  });
  it("failed scan", () => {
    expect(fixPushedOutcome(7, { status: "failed", scanRunId: 1, error: "OSV answered 500", timingsMs: {} })).toEqual({ outcome: "failed", error: "OSV answered 500" });
  });
});
