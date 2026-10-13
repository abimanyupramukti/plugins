// Generated from plugins/workspace-harness/core by scripts/sync-core.mts. Edit the original.
import { isAbsolute, resolve } from "node:path";
import { runGit } from "./git.mts";

export interface GitInfo {
  branch: string | null;
  isWorktree: boolean;
  isPlaceholderBranch: boolean;
  remote: string;
  base: string;
}

export interface BaseRef {
  remote: string;
  base: string;
}

/** What the launching app recorded about a worktree. */
export interface WorktreeHints {
  base: BaseRef | null;
  isPlaceholderBranch: boolean;
}

export type ReadWorktreeHints = (gitDir: string) => Promise<WorktreeHints>;

const DEFAULT_REMOTE = "origin";
const DEFAULT_BASE = "main";
const REMOTE_REF_PREFIX = "refs/remotes/";

/**
 * Reads branch, base branch, and worktree status for `cwd`. The base comes from the app's hints
 * when it has any, else the remote's default branch. Returns null outside a git repo.
 */
export async function readGitInfo(cwd: string, readHints?: ReadWorktreeHints): Promise<GitInfo | null> {
  const gitDir = await runGit(cwd, ["rev-parse", "--git-dir"]);
  if (gitDir === null) {
    return null;
  }
  const absoluteGitDir = isAbsolute(gitDir) ? gitDir : resolve(cwd, gitDir);
  const [commonDir, branch, hints] = await Promise.all([
    runGit(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
    runGit(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]),
    readHints ? readHints(absoluteGitDir) : Promise.resolve<WorktreeHints>({ base: null, isPlaceholderBranch: false }),
  ]);
  const base = hints.base ?? (await readDefaultBase(cwd));

  return {
    branch: branch && branch !== "HEAD" ? branch : null,
    isWorktree: commonDir !== null && resolve(commonDir) !== absoluteGitDir,
    isPlaceholderBranch: hints.isPlaceholderBranch,
    ...base,
  };
}

/** Splits `refs/remotes/<remote>/<branch>`; the first segment is read as the remote. */
export function parseRemoteRef(ref: string): BaseRef | null {
  const trimmed = ref.trim();
  if (!trimmed.startsWith(REMOTE_REF_PREFIX)) {
    return null;
  }
  const remainder = trimmed.slice(REMOTE_REF_PREFIX.length);
  const separator = remainder.indexOf("/");
  if (separator <= 0 || separator === remainder.length - 1) {
    return null;
  }
  return { remote: remainder.slice(0, separator), base: remainder.slice(separator + 1) };
}

/** Uses the remote's default branch, e.g. `origin/HEAD -> origin/main`. */
async function readDefaultBase(cwd: string): Promise<BaseRef> {
  const ref = await runGit(cwd, ["symbolic-ref", `${REMOTE_REF_PREFIX}${DEFAULT_REMOTE}/HEAD`]);
  return (ref ? parseRemoteRef(ref) : null) ?? { remote: DEFAULT_REMOTE, base: DEFAULT_BASE };
}
