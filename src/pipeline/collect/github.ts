import { ProviderError, request, type CollectDeps, type RawResponse } from "./http";

// Provider 1 of 4: GitHub — which commit is latest on the default branch, and its package-lock.json.

export type RepoRef = { owner: string; name: string };

const MAX_LOCKFILE_BYTES = 20 * 1024 * 1024; // architecture.md normalisation rules: reject > 20 MB

// The ONLY accepted input form (defends against server-side request forgery, architecture.md §1.6):
// https://github.com/<owner>/<repo>  (optional trailing "/" or ".git"). We build every GitHub URL ourselves.
const REPO_URL = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/;

export class InvalidRepoUrl extends Error {
  constructor(input: string) {
    super(`Not a public GitHub repo URL: "${input}". Use https://github.com/<owner>/<repo>`);
    this.name = "InvalidRepoUrl";
  }
}

export function parseRepoUrl(input: string): RepoRef {
  const match = REPO_URL.exec(input.trim());
  if (!match || match[2] === "." || match[2] === "..") throw new InvalidRepoUrl(input);
  return { owner: match[1], name: match[2] };
}

function githubHeaders(deps: CollectDeps, accept: string): HeadersInit {
  const token = deps.githubToken ?? process.env.GITHUB_TOKEN;
  return {
    Accept: accept,
    "User-Agent": "team-data-hub",
    ...(token ? { Authorization: `Bearer ${token}` } : {}), // raises the limit from 60 to 5,000 requests/hour
  };
}

// The commit id (SHA) at the tip of the default branch. "HEAD" = the default branch, so this is one call,
// and the "sha" media type makes GitHub answer with just the 40-character id instead of the whole commit.
export async function fetchLatestCommit(repo: RepoRef, deps: CollectDeps = {}): Promise<RawResponse> {
  const raw = await request(
    "github",
    `github:commit:${repo.owner}/${repo.name}@HEAD`,
    `https://api.github.com/repos/${repo.owner}/${repo.name}/commits/HEAD`,
    { headers: githubHeaders(deps, "application/vnd.github.sha") },
    deps,
    1024,
  );
  if (raw.httpStatus === 200 && !/^[0-9a-f]{40}$/.test(raw.text.trim())) {
    throw new ProviderError("github", "unexpected commit response");
  }
  return raw;
}

// package-lock.json exactly as it is in that commit (raw file host: no API quota used).
export async function fetchLockfile(repo: RepoRef, sha: string, deps: CollectDeps = {}): Promise<RawResponse> {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new ProviderError("github", `invalid commit id "${sha}"`);
  return request(
    "github",
    `github:lockfile:${repo.owner}/${repo.name}@${sha}`,
    `https://raw.githubusercontent.com/${repo.owner}/${repo.name}/${sha}/package-lock.json`,
    { headers: { "User-Agent": "team-data-hub" } },
    deps,
    MAX_LOCKFILE_BYTES,
  );
}
