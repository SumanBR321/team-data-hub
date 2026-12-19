// Stage 2 — PARSE: package-lock.json text → the list of installed package versions.
// Pure function: no network, no database (R-05). Rules: architecture.md "Normalisation rules", D-11, D-48.

export type Dependency = { name: string; version: string; isDev: boolean };

export class LockfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LockfileError";
  }
}

export const UNSUPPORTED_LOCKFILE = "Only npm lockfile v2/v3 supported";

type LockEntry = { version?: unknown; dev?: unknown; link?: unknown };

export function parseLockfile(text: string): Dependency[] {
  let lock: { lockfileVersion?: unknown; packages?: Record<string, LockEntry> };
  try {
    lock = JSON.parse(text);
  } catch {
    throw new LockfileError("package-lock.json is not valid JSON");
  }
  if (lock === null || typeof lock !== "object" || (lock.lockfileVersion !== 2 && lock.lockfileVersion !== 3) || !lock.packages) {
    throw new LockfileError(UNSUPPORTED_LOCKFILE); // v1 (npm 6) has no "packages" map — out of scope (D-11)
  }

  // name@version → isDev. A version installed in several places counts once, and is dev-only
  // only if EVERY copy is dev (D-48: e.g. y18n@3.2.1 is both runtime and dev in nodejs-goof).
  const merged = new Map<string, Dependency>();
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (path === "" || entry.link === true) continue; // "" = the project itself; link = local workspace folder
    const at = path.lastIndexOf("node_modules/");
    if (at === -1 || typeof entry.version !== "string") continue; // not an installed package
    const name = path.slice(at + "node_modules/".length); // keeps scopes: node_modules/@babel/core → @babel/core
    const version = entry.version;
    const isDev = entry.dev === true;
    const key = `${name}@${version}`;
    const seen = merged.get(key);
    merged.set(key, { name, version, isDev: seen ? seen.isDev && isDev : isDev });
  }
  return [...merged.values()].sort((a, b) => (a.name === b.name ? a.version.localeCompare(b.version) : a.name.localeCompare(b.name)));
}
