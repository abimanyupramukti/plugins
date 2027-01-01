import { appendFile, lstat, mkdir, readFile, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { runGit } from "./git.mts";

const CONTEXT_DIR_NAME = ".context";
const EXCLUDE_ENTRY = ".context/";

export async function findWorkspaceRoot(cwd: string): Promise<string> {
  return (await runGit(cwd, ["rev-parse", "--show-toplevel"])) || cwd;
}

/** Creates `<workspaceRoot>/.context` and keeps it out of git through the repository's exclude file. */
export async function ensureContextDir(workspaceRoot: string): Promise<void> {
  const root = await realpath(workspaceRoot);
  const contextDir = join(root, CONTEXT_DIR_NAME);

  await mkdir(contextDir, { recursive: true });
  const stats = await lstat(contextDir);
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new Error(`${contextDir} is not a plain directory`);
  }
  const resolved = await realpath(contextDir);
  if (resolved !== root && !resolved.startsWith(`${root}${sep}`)) {
    throw new Error(`${contextDir} resolves outside the workspace`);
  }

  await excludeFromGit(root);
}

/** The exclude file is shared by every worktree of the repository. */
async function excludeFromGit(root: string): Promise<void> {
  const excludePath = await runGit(root, ["rev-parse", "--git-path", "info/exclude"]);
  if (excludePath === null) {
    return;
  }
  const absolutePath = isAbsolute(excludePath) ? excludePath : resolve(root, excludePath);

  let current = "";
  try {
    current = await readFile(absolutePath, "utf8");
  } catch (error) {
    if (!isMissingFile(error)) {
      throw error;
    }
  }
  const lines = current.split(/\r?\n/).map((line) => line.trim());
  if (lines.includes(EXCLUDE_ENTRY) || lines.includes(CONTEXT_DIR_NAME)) {
    return;
  }

  await mkdir(dirname(absolutePath), { recursive: true });
  const separator = current.length > 0 && !current.endsWith("\n") ? "\n" : "";
  await appendFile(absolutePath, `${separator}${EXCLUDE_ENTRY}\n`, "utf8");
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
