import { constants } from "node:fs";
import { access, readFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { hookCwd, readHookInput, run, runHook, runOrThrow } from "./hook-io.mts";
import {
  bashCommand,
  COMMITLINT_CONFIG_FILES,
  commitlintReport,
  contextOutput,
  isCommitCommand,
  lfsPaths,
  lfsReport,
  packageJsonHasCommitlint,
  pathsStoredWhole,
} from "./rules.mts";

const RECENT_COMMIT_SECONDS = 300;

await runHook("after-commit", async () => {
  const input = await readHookInput();
  const command = bashCommand(input);
  if (!command || !isCommitCommand(command)) {
    return;
  }
  const root = (await runOrThrow("git", ["rev-parse", "--show-toplevel"], hookCwd(input))).trim();
  if (!(await headIsRecent(root))) {
    return;
  }
  const sha = (await runOrThrow("git", ["rev-parse", "--short", "HEAD"], root)).trim();
  const reports = (await Promise.all([lintReport(root, sha), wholeLfsFilesReport(root, sha)])).filter((report) => report !== null);
  if (reports.length > 0) {
    process.stdout.write(contextOutput(reports.join("\n\n")));
  }
});

async function lintReport(root: string, sha: string): Promise<string | null> {
  if (!(await hasCommitlintConfig(root))) {
    return null;
  }
  const commitlint = await findCommitlint(root);
  if (!commitlint) {
    return null;
  }
  const message = await runOrThrow("git", ["log", "-1", "--format=%B"], root);
  const lint = await run(commitlint, [], root, message);
  return lint.code === 0 || lint.code === null ? null : commitlintReport(sha, lint.output);
}

async function wholeLfsFilesReport(root: string, sha: string): Promise<string | null> {
  const changed = await run("git", ["diff-tree", "-r", "--root", "--no-commit-id", "--name-only", "--diff-filter=d", "-z", "HEAD"], root);
  if (changed.code !== 0 || !changed.stdout) {
    return null;
  }
  const attributes = await run("git", ["check-attr", "-z", "--stdin", "filter"], root, changed.stdout);
  const paths = new Set(lfsPaths(attributes.stdout));
  if (paths.size === 0) {
    return null;
  }
  const tree = await run("git", ["ls-tree", "-r", "-l", "-z", "--full-tree", "HEAD"], root);
  const storedWhole = pathsStoredWhole(tree.stdout).filter((path) => paths.has(path));
  return storedWhole.length > 0 ? lfsReport(sha, storedWhole) : null;
}

async function hasCommitlintConfig(root: string): Promise<boolean> {
  for (const file of COMMITLINT_CONFIG_FILES) {
    if (await isPresent(join(root, file))) {
      return true;
    }
  }
  try {
    return packageJsonHasCommitlint(await readFile(join(root, "package.json"), "utf8"));
  } catch {
    return false;
  }
}

async function headIsRecent(root: string): Promise<boolean> {
  const committedAt = Number((await runOrThrow("git", ["log", "-1", "--format=%ct"], root)).trim());
  return Number.isFinite(committedAt) && Date.now() / 1000 - committedAt <= RECENT_COMMIT_SECONDS;
}

async function findCommitlint(root: string): Promise<string | null> {
  const candidates = [
    join(root, "node_modules", ".bin", "commitlint"),
    ...(process.env.PATH ?? "").split(delimiter).filter(Boolean).map((directory) => join(directory, "commitlint")),
  ];
  for (const candidate of candidates) {
    if (await isPresent(candidate, constants.X_OK)) {
      return candidate;
    }
  }
  return null;
}

async function isPresent(path: string, mode = constants.F_OK): Promise<boolean> {
  try {
    await access(path, mode);
    return true;
  } catch {
    return false;
  }
}
