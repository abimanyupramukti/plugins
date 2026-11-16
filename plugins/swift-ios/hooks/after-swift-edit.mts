import { constants } from "node:fs";
import { access, realpath } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { hookCwd, readHookInput, run, runHook, runOrThrow } from "./hook-io.mts";
import { configCandidates, contextOutput, editedSwiftFile, lintReport, violationLines } from "./rules.mts";

await runHook("after-swift-edit", async () => {
  const input = await readHookInput();
  const edited = editedSwiftFile(input, hookCwd(input));
  if (!edited || !(await isPresent(edited))) {
    return;
  }
  const file = await realpath(edited);
  const swiftlint = await findOnPath("swiftlint");
  if (!swiftlint) {
    return;
  }
  const gitRoot = (await runOrThrow("git", ["rev-parse", "--show-toplevel"], dirname(file))).trim();
  const config = await firstPresent(configCandidates(file, gitRoot));
  if (!config) {
    return;
  }
  const lint = await run(swiftlint, ["lint", "--quiet", "--config", config, file], dirname(config));
  const violations = violationLines(lint.output);
  if (violations.length > 0) {
    process.stdout.write(contextOutput(lintReport(file, config, violations)));
  }
});

async function firstPresent(paths: readonly string[]): Promise<string | null> {
  for (const path of paths) {
    if (await isPresent(path)) {
      return path;
    }
  }
  return null;
}

async function findOnPath(name: string): Promise<string | null> {
  const directories = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  for (const directory of directories) {
    const candidate = join(directory, name);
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
