import { readFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import { runGit } from "./git";

export interface GitInfo {
  branch: string | null;
  isWorktree: boolean;
  isPlaceholderBranch: boolean;
  remote: string;
  base: string;
}

interface BaseRef {
  remote: string;
  base: string;
}

interface PaseoWorktreeMetadata {
  base: BaseRef | null;
  isPlaceholderBranch: boolean;
}

const DEFAULT_REMOTE = "origin";
const DEFAULT_BASE = "main";
const REMOTE_REF_PREFIX = "refs/remotes/";

/** Reads branch, base branch, and worktree status for `cwd`. Returns null outside a git repo. */
export async function readGitInfo(cwd: string): Promise<GitInfo | null> {
  const gitDir = await runGit(cwd, ["rev-parse", "--git-dir"]);
  if (gitDir === null) {
    return null;
  }
  const absoluteGitDir = isAbsolute(gitDir) ? gitDir : resolve(cwd, gitDir);
  const [commonDir, branch, metadata] = await Promise.all([
    runGit(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
    runGit(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]),
    readPaseoWorktreeMetadata(absoluteGitDir),
  ]);
  const base = metadata.base ?? (await readDefaultBase(cwd));

  return {
    branch: branch && branch !== "HEAD" ? branch : null,
    isWorktree: commonDir !== null && resolve(commonDir) !== absoluteGitDir,
    isPlaceholderBranch: metadata.isPlaceholderBranch,
    ...base,
  };
}

/**
 * Paseo records the base picked for each worktree in `<git-dir>/paseo/worktree.json`.
 * Any read or parse failure falls back to the repository default.
 */
async function readPaseoWorktreeMetadata(gitDir: string): Promise<PaseoWorktreeMetadata> {
  const empty: PaseoWorktreeMetadata = { base: null, isPlaceholderBranch: false };
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(join(gitDir, "paseo", "worktree.json"), "utf8"));
  } catch {
    return empty;
  }
  if (!isRecord(parsed)) {
    return empty;
  }

  const autoName = parsed.firstAgentBranchAutoName;
  const isPlaceholderBranch = isRecord(autoName) && autoName.status === "pending";
  const baseRef = typeof parsed.baseRef === "string" ? parseRemoteRef(parsed.baseRef) : null;
  const baseRefName = typeof parsed.baseRefName === "string" ? parsed.baseRefName.trim() : "";

  if (baseRef) {
    return { base: baseRef, isPlaceholderBranch };
  }
  if (baseRefName) {
    return { base: { remote: DEFAULT_REMOTE, base: baseRefName }, isPlaceholderBranch };
  }
  return { base: null, isPlaceholderBranch };
}

/** Uses the remote's default branch, e.g. `origin/HEAD -> origin/main`. */
async function readDefaultBase(cwd: string): Promise<BaseRef> {
  const ref = await runGit(cwd, ["symbolic-ref", `${REMOTE_REF_PREFIX}${DEFAULT_REMOTE}/HEAD`]);
  return (ref ? parseRemoteRef(ref) : null) ?? { remote: DEFAULT_REMOTE, base: DEFAULT_BASE };
}

/** Splits `refs/remotes/<remote>/<branch>`; the first segment is read as the remote. */
function parseRemoteRef(ref: string): BaseRef | null {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
