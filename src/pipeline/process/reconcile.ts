import type { FindingCandidate } from "./findings";
import type { Dependency } from "./lockfile";

// Stage 8 — RECONCILE: compare what a SUCCESSFUL scan found with the repo's open findings and decide
// what to open, update and close (architecture.md "Reconcile", D-24, D-38). Pure: it returns a plan;
// step 3.8 applies the plan to the database inside one transaction. A failed scan never gets here.

export type OpenFinding = { id: number; package: string; version: string };

export type ReconcilePlan = {
  open: FindingCandidate[]; // new vulnerable package@version → insert as open
  update: { id: number; candidate: FindingCandidate }[]; // still present → refresh rank/reason (assignee kept)
  close: { id: number; reason: "upgraded_or_removed" | "advisory_changed" }[];
  // closed because the version changed, but the NEW version of that package is still vulnerable
  stillVulnerable: { closedId: number; package: string; newVersion: string; fixHint: string }[];
};

const key = (p: { package: string; version: string }) => `${p.package}@${p.version}`;

export function planReconcile(openFindings: OpenFinding[], candidates: FindingCandidate[], installed: Dependency[]): ReconcilePlan {
  const candidateByKey = new Map(candidates.map((c) => [key(c), c]));
  const openKeys = new Set(openFindings.map(key));
  const installedKeys = new Set(installed.map((d) => `${d.name}@${d.version}`));

  const plan: ReconcilePlan = { open: [], update: [], close: [], stillVulnerable: [] };

  for (const f of openFindings) {
    const c = candidateByKey.get(key(f));
    if (c) {
      plan.update.push({ id: f.id, candidate: c });
    } else if (installedKeys.has(key(f))) {
      plan.close.push({ id: f.id, reason: "advisory_changed" }); // same version, but OSV no longer lists a flaw
    } else {
      plan.close.push({ id: f.id, reason: "upgraded_or_removed" }); // the code changed: proof of the fix (D-38)
      const replacement = candidates.find((c) => c.package === f.package && !openKeys.has(key(c)));
      if (replacement) {
        plan.stillVulnerable.push({ closedId: f.id, package: f.package, newVersion: replacement.version, fixHint: replacement.fixHint });
      }
    }
  }
  for (const c of candidates) if (!openKeys.has(key(c))) plan.open.push(c);
  return plan;
}
