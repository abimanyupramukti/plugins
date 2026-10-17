import { execFile } from "node:child_process";
import { readFile, rm, rmdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, sep } from "node:path";
import { promisify } from "node:util";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { ArchivedLeftover, LeftoverCleanup, Worktree } from "../shared/worktrees";
import { readGitInfo } from "./core/git-info.mts";
import { runGit } from "./core/git.mts";

const execFileAsync = promisify(execFile);

type PaseoApi = PluginHandlerContext["paseo"];

const BRANCH_PREFIX = "refs/heads/";
const WORKSPACE_PAGE_SIZE = 200;
const MAX_WORKSPACE_PAGES = 10;
/** Removing a worktree deletes its whole checkout, which takes longer than a read. */
const GIT_WRITE_TIMEOUT_MS = 60_000;
/** Path segments that identify the tool that made an external worktree. */
const TOOL_DIRECTORIES: Record<string, string> = {
  ".conductor": "Conductor",
  ".supacode": "Supacode",
  ".cursor": "Cursor",
  ".codex": "Codex",
  ".claude": "Claude Code",
};

/** Every worktree of the repository that contains `cwd`, including ones made by other tools. */
export async function listWorktrees(
  paseo: PaseoApi,
  { cwd }: { cwd: string },
): Promise<{ worktrees: Worktree[]; leftovers: ArchivedLeftover[] }> {
  const [porcelain, topLevel, workspaces] = await Promise.all([
    runGit(cwd, ["worktree", "list", "--porcelain"]),
    runGit(cwd, ["rev-parse", "--show-toplevel"]),
    listWorkspaceDirectories(paseo),
  ]);
  if (porcelain === null) {
    return { worktrees: [], leftovers: [] };
  }
  const paseoRoot = paseoWorktreesRoot();
  const worktrees = porcelain
    .split(/\n\s*\n/)
    .map((block, index) => parseWorktree(block, index === 0))
    .filter((record): record is ParsedWorktree => record !== null)
    .map(({ isMain, ...record }) => ({
      ...record,
      isCurrent: record.path === topLevel,
      category: isMain ? ("main" as const) : record.path.startsWith(paseoRoot) ? ("paseo" as const) : ("external" as const),
      tool: isMain ? null : toolFor(record.path),
      workspaceId: workspaces.get(record.path) ?? null,
    }));
  const leftovers = await findArchivedLeftovers(worktrees, workspaces);
  return { worktrees, leftovers };
}

/**
 * Removes what archived Paseo worktrees of the repository left behind, one at a time so git's locks never clash.
 * The leftovers are looked up again here rather than taken from the client, so nothing active is touched.
 */
export async function removeArchivedLeftovers(
  paseo: PaseoApi,
  { cwd }: { cwd: string },
): Promise<{ results: LeftoverCleanup[] }> {
  const { worktrees, leftovers } = await listWorktrees(paseo, { cwd });
  const main = worktrees.find((worktree) => worktree.category === "main");
  if (!main) {
    return { results: [] };
  }
  const registered = new Set(worktrees.map((worktree) => worktree.path));
  const defaultBranch = await remoteDefaultBranch(main.path);
  const results: LeftoverCleanup[] = [];
  for (const leftover of leftovers) {
    results.push(await cleanLeftover(main.path, leftover, registered.has(leftover.path), defaultBranch));
  }
  await runGit(main.path, ["worktree", "prune"]);
  // Paseo keeps one folder per project under its worktrees root; drop it once its last worktree is gone.
  const paseoRoot = paseoWorktreesRoot();
  const parents = new Set(leftovers.map((leftover) => dirname(leftover.path)));
  for (const parent of parents) {
    if ((parent + sep).startsWith(paseoRoot) && parent + sep !== paseoRoot) {
      await rmdir(parent).catch(() => undefined);
    }
  }
  return { results };
}

/**
 * Force-deletes the branch an archived Paseo worktree left behind, including commits that are merged nowhere.
 * The leftover is looked up again, so a branch that another worktree has checked out is never touched, and a
 * leftover whose folder is still on disk must go through Clean up first.
 */
export async function forceDeleteArchivedBranch(
  paseo: PaseoApi,
  { cwd, workspaceId }: { cwd: string; workspaceId: string },
): Promise<LeftoverCleanup> {
  const { worktrees, leftovers } = await listWorktrees(paseo, { cwd });
  const main = worktrees.find((worktree) => worktree.category === "main");
  const leftover = leftovers.find((candidate) => candidate.workspaceId === workspaceId);
  if (!main || !leftover?.branch) {
    throw new Error("This archived workspace has no unused branch left to delete.");
  }
  if (leftover.folderExists) {
    throw new Error("Its folder is still on disk; clean it up first.");
  }
  const failure = await gitFailure(main.path, ["branch", "-D", leftover.branch]);
  return {
    workspaceId,
    name: leftover.name,
    removedFolder: false,
    deletedBranch: failure === null ? leftover.branch : null,
    error: failure === null ? null : `Kept branch ${leftover.branch}: ${failure}`,
  };
}

/** Removes the folder first, since git refuses to delete a branch that a worktree still has checked out. */
async function cleanLeftover(
  repo: string,
  leftover: ArchivedLeftover,
  isRegistered: boolean,
  defaultBranch: string | null,
): Promise<LeftoverCleanup> {
  const result: LeftoverCleanup = {
    workspaceId: leftover.workspaceId,
    name: leftover.name,
    removedFolder: false,
    deletedBranch: null,
    error: null,
  };
  if (leftover.folderExists) {
    // Without --force, git keeps a worktree with uncommitted or untracked changes.
    const failure = isRegistered
      ? await gitFailure(repo, ["worktree", "remove", leftover.path])
      : await rm(leftover.path, { recursive: true, force: true }).then(
          () => null,
          (error: unknown) => String(error),
        );
    if (failure !== null) {
      return { ...result, error: `Kept the folder: ${failure}` };
    }
    result.removedFolder = true;
  }
  if (leftover.branch) {
    // -d keeps a branch with commits that are not merged or pushed. It compares with the main checkout's branch
    // when the branch has no upstream, so a branch already merged into the remote's default branch is also deleted.
    let failure = await gitFailure(repo, ["branch", "-d", leftover.branch]);
    if (failure !== null && defaultBranch && (await isMergedInto(repo, leftover.branch, defaultBranch))) {
      failure = await gitFailure(repo, ["branch", "-D", leftover.branch]);
    }
    if (failure !== null) {
      return { ...result, error: `Kept branch ${leftover.branch}: ${failure}` };
    }
    result.deletedBranch = leftover.branch;
  }
  return result;
}

/** A workspace as Paseo records it in `projects/workspaces.json`, which also keeps archived workspaces. */
interface WorkspaceRecord {
  workspaceId: string;
  cwd: string;
  displayName?: string;
  title?: string | null;
  branch?: string | null;
  mainRepoRoot?: string;
  isPaseoOwnedWorktree?: boolean;
  archivedAt?: string | null;
}

/**
 * Archived worktrees that Paseo created for this repository and whose folder or branch is still there.
 * Paseo deletes the folder when it archives one of its worktrees but keeps the branch. The plugin API lists
 * active workspaces only, so archived ones are read from Paseo's own registry; if its format changes, nothing
 * is listed.
 */
async function findArchivedLeftovers(
  worktrees: Worktree[],
  activeDirectories: Map<string, string>,
): Promise<ArchivedLeftover[]> {
  const main = worktrees.find((worktree) => worktree.category === "main");
  if (!main) {
    return [];
  }
  const paseoRoot = paseoWorktreesRoot();
  const records = (await readWorkspaceRecords()).filter(
    (record) =>
      record.isPaseoOwnedWorktree === true &&
      Boolean(record.archivedAt) &&
      record.mainRepoRoot === main.path &&
      record.cwd.startsWith(paseoRoot) &&
      !activeDirectories.has(record.cwd),
  );
  const leftovers: ArchivedLeftover[] = [];
  const seenPaths = new Set<string>();
  const seenBranches = new Set<string>();
  for (const record of records) {
    if (seenPaths.has(record.cwd)) {
      continue;
    }
    seenPaths.add(record.cwd);
    // A branch checked out in any other worktree is in use; the leftover folder itself is removed first.
    const inUse = worktrees.some((worktree) => worktree.path !== record.cwd && worktree.branch === record.branch);
    const branch =
      record.branch && !inUse && !seenBranches.has(record.branch) && (await branchExists(main.path, record.branch))
        ? record.branch
        : null;
    const folderExists = await stat(record.cwd).then(
      () => true,
      () => false,
    );
    if (!branch && !folderExists) {
      continue;
    }
    if (branch) {
      seenBranches.add(branch);
    }
    leftovers.push({
      workspaceId: record.workspaceId,
      name: record.title || record.displayName || record.cwd.split(sep).pop() || record.cwd,
      path: record.cwd,
      folderExists,
      branch,
    });
  }
  return leftovers;
}

async function readWorkspaceRecords(): Promise<WorkspaceRecord[]> {
  try {
    const parsed: unknown = JSON.parse(await readFile(join(paseoHome(), "projects", "workspaces.json"), "utf8"));
    return Array.isArray(parsed)
      ? parsed.filter(
          (record): record is WorkspaceRecord =>
            typeof record?.workspaceId === "string" && typeof record?.cwd === "string",
        )
      : [];
  } catch {
    return [];
  }
}

async function branchExists(repo: string, branch: string): Promise<boolean> {
  return (await runGit(repo, ["rev-parse", "--verify", "--quiet", `${BRANCH_PREFIX}${branch}`])) !== null;
}

/** The remote-tracking ref of the remote's default branch, such as `refs/remotes/origin/main`, if it exists. */
async function remoteDefaultBranch(repo: string): Promise<string | null> {
  const git = await readGitInfo(repo);
  const ref = git ? `refs/remotes/${git.remote}/${git.base}` : null;
  return ref && (await runGit(repo, ["rev-parse", "--verify", "--quiet", ref])) !== null ? ref : null;
}

async function isMergedInto(repo: string, branch: string, ref: string): Promise<boolean> {
  return (await runGit(repo, ["merge-base", "--is-ancestor", `${BRANCH_PREFIX}${branch}`, ref])) !== null;
}

/** Runs a git command that changes the repository. Returns git's message when it fails, which `runGit` drops. */
async function gitFailure(cwd: string, args: string[]): Promise<string | null> {
  try {
    await execFileAsync("git", args, { cwd, timeout: GIT_WRITE_TIMEOUT_MS });
    return null;
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr?.trim();
    // The panel has no force option, so git's hint to use --force is left out.
    return stderr
      ? stderr.split("\n")[0].replace(/^(error|fatal): /, "").replace(/, use --force to delete it$/, "")
      : String(error);
  }
}

function paseoHome(): string {
  return process.env.PASEO_HOME ?? join(homedir(), ".paseo");
}

function paseoWorktreesRoot(): string {
  return join(paseoHome(), "worktrees") + sep;
}

type ParsedWorktree = Pick<Worktree, "path" | "branch" | "head" | "locked"> & { isMain: boolean };

/** Parses one `--porcelain` record; bare repositories have no checkout to open and are skipped. */
function parseWorktree(block: string, isMain: boolean): ParsedWorktree | null {
  const fields = new Map<string, string>();
  for (const line of block.split("\n")) {
    const separator = line.indexOf(" ");
    fields.set(separator === -1 ? line : line.slice(0, separator), separator === -1 ? "" : line.slice(separator + 1));
  }
  const path = fields.get("worktree");
  if (!path || fields.has("bare")) {
    return null;
  }
  const ref = fields.get("branch");
  return {
    path,
    branch: ref ? ref.replace(BRANCH_PREFIX, "") : null,
    head: fields.get("HEAD") ?? null,
    locked: fields.has("locked"),
    isMain,
  };
}

function toolFor(path: string): string | null {
  const segment = path.split(sep).find((part) => part in TOOL_DIRECTORIES);
  return segment ? TOOL_DIRECTORIES[segment] : null;
}

/** Maps each active workspace's directory to its id, across every project. */
async function listWorkspaceDirectories(paseo: PaseoApi): Promise<Map<string, string>> {
  const directories = new Map<string, string>();
  let cursor: string | undefined;
  for (let pageCount = 0; pageCount < MAX_WORKSPACE_PAGES; pageCount += 1) {
    const { entries, pageInfo } = await paseo.workspaces.list({
      page: { limit: WORKSPACE_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
    });
    for (const workspace of entries) {
      if (workspace.workspaceDirectory && !workspace.archivingAt && !directories.has(workspace.workspaceDirectory)) {
        directories.set(workspace.workspaceDirectory, workspace.id);
      }
    }
    if (!pageInfo.nextCursor) {
      break;
    }
    cursor = pageInfo.nextCursor;
  }
  return directories;
}
