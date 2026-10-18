// Shared state for migration autopilot: read by the Stop hook, written by state.mts.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const STATE_RELATIVE = ".context/migration-autopilot.json";
export const MAX_IDLE = 3;

export type Scope = "slice" | "item" | "migration";

export interface AutopilotState {
  scope: Scope;
  target: string;
  planFile: string;
  logDoc: string;
  startedAt: string;
  progress: string;
  lastProgress: string | null;
  next: string;
  idle: number;
  hardStop: string | null;
}

export function repoRoot(cwd: string): string {
  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" });
  return result.status === 0 && result.stdout.trim() ? result.stdout.trim() : cwd;
}

export function statePath(cwd: string): string {
  return join(repoRoot(cwd), STATE_RELATIVE);
}

/** Returns null when autopilot is off or the file can't be read as a state object. */
export function readState(path: string): AutopilotState | null {
  if (!existsSync(path)) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (typeof parsed !== "object" || parsed === null || !("scope" in parsed)) {
      return null;
    }
    return parsed as AutopilotState;
  } catch {
    return null;
  }
}

export function writeState(path: string, state: AutopilotState): void {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  writeFileSync(temp, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(temp, path);
}

/** Keeps the state file out of commits when the repo doesn't already ignore .context/. */
export function ensureIgnored(cwd: string): void {
  const root = repoRoot(cwd);
  const ignored = spawnSync("git", ["check-ignore", "-q", STATE_RELATIVE], { cwd: root });
  if (ignored.status === 0 || ignored.status === null) {
    return;
  }
  const gitDir = spawnSync("git", ["rev-parse", "--git-path", "info/exclude"], { cwd: root, encoding: "utf8" });
  if (gitDir.status !== 0) {
    return;
  }
  const exclude = join(root, gitDir.stdout.trim());
  mkdirSync(dirname(exclude), { recursive: true });
  appendFileSync(exclude, `\n${STATE_RELATIVE}\n`);
}
