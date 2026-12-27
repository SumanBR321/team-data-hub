// Turns an activity_log row into words, in one place for the Activity page and the finding timeline.
// Finding actions end ready for the finding's name ("closed", "made Asha the owner of").
type Details = { package?: string; version?: string; assignee_name?: string; repo?: string; name?: string; role?: string } | null;

export const ACTIVITY_FILTERS = {
  "finding.opened": "Findings opened",
  "finding.closed": "Findings closed",
  "finding.assigned": "Owners assigned",
  "finding.fix_pushed": "Fixes pushed",
  "scan.failed": "Failed scans",
  "repo.added": "Repos added",
  "user.invited": "People invited",
  "permission.denied": "Access refused",
};

export function activityText(action: string, details: Details): string {
  const d = details ?? {};
  switch (action) {
    case "finding.opened": return "opened";
    case "finding.closed": return "closed";
    case "finding.assigned": return d.assignee_name ? `made ${d.assignee_name} the owner of` : "set the owner of";
    case "finding.fix_pushed": return "pushed a fix for";
    case "finding.unassigned_by_move": return "removed the owner, who moved or left, from";
    case "scan.started": return "started a scan";
    case "scan.succeeded": return "finished a scan";
    case "scan.failed": return "could not finish a scan";
    case "scan.rate_limited": return "asked for a rescan too soon after the last one";
    case "repo.added": return `added the repo ${d.repo ?? ""}`.trim();
    case "repo.removed": return `removed the repo ${d.repo ?? ""}`.trim();
    case "org.created": return `created the organisation ${d.name ?? ""}`.trim();
    case "team.created": return `created the team ${d.name ?? ""}`.trim();
    case "user.invited": return d.role ? `invited someone as ${d.role}` : "invited someone";
    case "user.moved": return "moved someone to another team";
    case "user.role_changed": return "changed someone's role";
    case "user.disabled": return "deactivated someone";
    case "auth.first_login": return "signed in for the first time";
    case "permission.denied": return "tried something their role does not allow";
    default: return action.replace(".", " ").replaceAll("_", " "); // a new action still reads as words
  }
}

// On a finding's own page its name is already known, so the sentence ends without it.
export function timelineText(action: string, details: Details): string {
  const text = activityText(action, details);
  return text === "opened" || text === "closed" ? `${text} this finding` : text.replace(/,? (of|for|from)$/, "");
}
