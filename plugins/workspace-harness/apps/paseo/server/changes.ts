import { execFile } from "node:child_process";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ChangedFile, ChangeScope } from "../shared/changes";
import { readGitInfo, type ReadWorktreeHints } from "./core/git-info.mts";
import { runGit } from "./core/git.mts";
import { highlightPatch } from "./highlight";

const execFileAsync = promisify(execFile);

const GIT_TIMEOUT_MS = 30_000;
const GIT_MAX_BUFFER = 64 * 1024 * 1024;
const MAX_PATCH_LINES = 400;
/** Per-worktree refs, so each checkout of a repository keeps its own turn. */
const TURN_START_REF = "refs/worktree/workspace-harness/turn-start";
const TURN_END_REF = "refs/worktree/workspace-harness/turn-end";

interface ChangesInput {
  cwd: string;
  scope: ChangeScope;
}

/** Records the working tree when an agent turn starts, and clears the previous turn's end. */
export async function recordTurnStart(cwd: string): Promise<void> {
  const tree = await snapshotWorkingTree(cwd);
  if (tree === null) {
    return;
  }
  await runGit(cwd, ["update-ref", TURN_START_REF, tree]);
  await runGit(cwd, ["update-ref", "-d", TURN_END_REF]);
}

export async function recordTurnEnd(cwd: string): Promise<void> {
  const tree = await snapshotWorkingTree(cwd);
  if (tree !== null) {
    await runGit(cwd, ["update-ref", TURN_END_REF, tree]);
  }
}

export async function readChanges({ cwd, scope }: ChangesInput, readHints: ReadWorktreeHints) {
  const current = await snapshotWorkingTree(cwd);
  if (current === null) {
    return { description: "Not a git repository", baseRef: null, sections: [] };
  }
  if (scope === "all") {
    const git = await readGitInfo(cwd, readHints);
    const baseRef = git ? `${git.remote}/${git.base}` : null;
    const mergeBase = baseRef ? await runGit(cwd, ["merge-base", baseRef, "HEAD"]) : null;
    if (!mergeBase) {
      return { description: `No merge base with ${baseRef ?? "the base branch"}`, baseRef, sections: [] };
    }
    const [committed, uncommitted] = await Promise.all([
      diffTrees(cwd, mergeBase, "HEAD"),
      diffTrees(cwd, "HEAD", current),
    ]);
    return {
      description: `Against ${baseRef}`,
      baseRef,
      sections: [
        { id: "uncommitted" as const, title: "Uncommitted", files: uncommitted },
        { id: "committed" as const, title: `Committed since ${baseRef}`, files: committed },
      ],
    };
  }
  const [start, end] = await Promise.all([
    runGit(cwd, ["rev-parse", "--verify", "--quiet", TURN_START_REF]),
    runGit(cwd, ["rev-parse", "--verify", "--quiet", TURN_END_REF]),
  ]);
  if (!start) {
    return { description: "No agent turn recorded in this workspace yet", baseRef: null, sections: [] };
  }
  return {
    description: end ? "Last agent turn" : "Current agent turn, still running",
    baseRef: null,
    sections: [{ id: "turn" as const, title: "Changed during the turn", files: await diffTrees(cwd, start, end ?? current) }],
  };
}

/**
 * Writes the working tree, untracked files included, as a tree object without touching the real
 * index. A copy of the index keeps git's file stat cache, so only changed files are rehashed.
 */
async function snapshotWorkingTree(cwd: string): Promise<string | null> {
  const indexPath = await runGit(cwd, ["rev-parse", "--path-format=absolute", "--git-path", "index"]);
  if (indexPath === null) {
    return null;
  }
  const directory = await mkdtemp(join(tmpdir(), "workspace-harness-"));
  const env = { ...process.env, GIT_INDEX_FILE: join(directory, "index") };
  try {
    await copyFile(indexPath, env.GIT_INDEX_FILE).catch(() => undefined);
    await git(cwd, ["add", "--all"], env);
    return (await git(cwd, ["write-tree"], env)).trim();
  } catch (error) {
    console.error(`[workspace-harness] working tree snapshot failed for ${cwd}`, error);
    return null;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function diffTrees(cwd: string, from: string, to: string): Promise<ChangedFile[]> {
  const [nameStatus, numstat, patch] = await Promise.all([
    git(cwd, ["diff", "--name-status", "-z", "-M", from, to]),
    git(cwd, ["diff", "--numstat", "-z", "-M", from, to]),
    git(cwd, ["diff", "--no-color", "--no-ext-diff", "-M", from, to]),
  ]);
  const counts = parseNumstat(numstat);
  const patches = patch.split(/^(?=diff --git )/m).filter((block) => block.startsWith("diff --git "));
  return parseNameStatus(nameStatus).map((file, index) => {
    const lines = patches[index]?.split("\n").slice(1).filter((line, at, all) => at < all.length - 1 || line) ?? [];
    const count = counts[index];
    const shown = lines.slice(0, MAX_PATCH_LINES);
    return {
      ...file,
      additions: count?.additions ?? null,
      deletions: count?.deletions ?? null,
      patch: shown,
      highlights: highlightPatch(shown, file.path),
      truncated: lines.length > MAX_PATCH_LINES,
    };
  });
}

/** `-z` name-status: status, then one path, or two for renames and copies. */
function parseNameStatus(output: string): Pick<ChangedFile, "path" | "oldPath" | "status">[] {
  const fields = output.split("\0").filter(Boolean);
  const files = [];
  for (let at = 0; at < fields.length; ) {
    const status = fields[at++];
    const hasTwoPaths = status.startsWith("R") || status.startsWith("C");
    const oldPath = hasTwoPaths ? fields[at++] : null;
    files.push({ status: status.charAt(0), oldPath, path: fields[at++] });
  }
  return files;
}

/** `-z` numstat: `add\tdel\tpath`, or `add\tdel\t` followed by old and new paths for renames. */
function parseNumstat(output: string): { additions: number | null; deletions: number | null }[] {
  const fields = output.split("\0");
  const counts = [];
  for (let at = 0; at < fields.length; at++) {
    const [additions, deletions, path] = fields[at].split("\t");
    if (deletions === undefined) {
      continue;
    }
    if (path === "") {
      at += 2;
    }
    counts.push({ additions: toCount(additions), deletions: toCount(deletions) });
  }
  return counts;
}

/** Binary files report `-`. */
function toCount(value: string): number | null {
  return value === "-" ? null : Number(value);
}

async function git(cwd: string, args: string[], env?: NodeJS.ProcessEnv): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, env, timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_BUFFER });
  return stdout;
}
