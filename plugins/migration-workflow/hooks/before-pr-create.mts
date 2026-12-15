import { readdir, readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type HookInput, hookCwd, readHookInput, run, runHook, runOrThrow } from "./hook-io.mts";
import {
  bashCommand,
  changesPrText,
  denyOutput,
  fillFromPr,
  findPrCreate,
  isMigrationBranch,
  isPlanFileText,
  parsePrCreateArgs,
  planLintRules,
  prLintArgs,
  type PrCreateArgs,
  splitShellCommands,
  t3PrWrite,
} from "./pr-lint-rules.mts";

const PR_LINT = fileURLToPath(new URL("../skills/migrate/scripts/pr-lint.py", import.meta.url));
const PLAN_COPY = join(".context", "migration-plan.md");
const SEARCH_ROOTS: ReadonlyArray<{ dir: string; depth: number }> = [
  { dir: "docs", depth: 3 },
  { dir: ".context", depth: 1 },
];
const SKIPPED_DIRS = new Set(["node_modules", ".git", "worktrees", "visuals"]);
const LINT_FAILED = 1;

await runHook("before-pr-create", async () => {
  const input = await readHookInput();
  const args = shellPrArgs(input) ?? (await t3PrArgs(input));
  if (!args || args.fill || args.title === null || (args.body === null && args.bodyFile === null)) {
    return;
  }
  const cwd = hookCwd(input);
  const root = (await runOrThrow("git", ["rev-parse", "--show-toplevel"], cwd)).trim();
  const rules = planLintRules(await planTexts(root));
  if (rules.deny.length === 0) {
    return;
  }
  const branch = args.head ?? (await runOrThrow("git", ["branch", "--show-current"], cwd)).trim();
  if (!isMigrationBranch(branch, rules.prefixes)) {
    return;
  }
  const body = args.body ?? (await readBodyFile(cwd, args.bodyFile));
  if (body === null) {
    return;
  }
  const lint = await run("python3", ["-I", PR_LINT, ...prLintArgs(args.title, rules.deny)], cwd, body);
  if (lint.code === LINT_FAILED) {
    process.stdout.write(denyOutput(lint.output));
  }
});

function shellPrArgs(input: HookInput): PrCreateArgs | null {
  const command = bashCommand(input);
  if (!command || !command.includes("gh") || !command.includes("create")) {
    return null;
  }
  const commands = splitShellCommands(command);
  const prArgs = commands ? findPrCreate(commands) : null;
  return prArgs ? parsePrCreateArgs(prArgs) : null;
}

async function t3PrArgs(input: HookInput): Promise<PrCreateArgs | null> {
  const write = t3PrWrite(input);
  if (!write || !changesPrText(write.args)) {
    return null;
  }
  if (!write.isUpdate) {
    return write.args;
  }
  const selector = write.number === null ? [] : [String(write.number)];
  const pr = await runOrThrow("gh", ["pr", "view", ...selector, "--json", "title,body,headRefName"], hookCwd(input));
  return fillFromPr(write.args, pr);
}

async function planTexts(root: string): Promise<string[]> {
  const files = new Set<string>([join(root, PLAN_COPY)]);
  for (const { dir, depth } of SEARCH_ROOTS) {
    for (const file of await markdownFiles(join(root, dir), depth)) {
      files.add(file);
    }
  }
  const texts: string[] = [];
  for (const file of files) {
    const text = await readText(file);
    if (text !== null && isPlanFileText(text)) {
      texts.push(text);
    }
  }
  return texts;
}

async function markdownFiles(dir: string, depth: number): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(path);
    } else if (entry.isDirectory() && depth > 1 && !SKIPPED_DIRS.has(entry.name)) {
      files.push(...(await markdownFiles(path, depth - 1)));
    }
  }
  return files;
}

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

async function readBodyFile(cwd: string, bodyFile: string | null): Promise<string | null> {
  if (bodyFile === null || bodyFile === "-") {
    return null;
  }
  return readText(isAbsolute(bodyFile) ? bodyFile : join(cwd, bodyFile));
}
