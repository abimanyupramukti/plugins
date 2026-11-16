import { access } from "node:fs/promises";
import { join } from "node:path";
import { hookCwd, readHookInput, run, runHook, runOrThrow } from "./hook-io.mts";
import {
  bashCommand,
  COMMITLINT_CONFIG_FILES,
  contextOutput,
  isPrCreateCommand,
  parseLabelCount,
  parsePullRequest,
  pullRequestProblems,
  pullRequestReport,
  usesConventionalCommits,
} from "./rules.mts";

const HISTORY_DEPTH = "30";

await runHook("after-pr-create", async () => {
  const input = await readHookInput();
  const command = bashCommand(input);
  if (!command || !isPrCreateCommand(command)) {
    return;
  }
  const cwd = hookCwd(input);
  const pullRequest = parsePullRequest(await runOrThrow("gh", ["pr", "view", "--json", "number,title,assignees,labels,baseRefName"], cwd));
  if (!pullRequest) {
    return;
  }
  const labels = await run("gh", ["label", "list", "--limit", "1", "--json", "name"], cwd);
  const problems = pullRequestProblems({
    pullRequest,
    repoHasLabels: labels.code === 0 ? countAsPresence(parseLabelCount(labels.stdout)) : null,
    usesConventionalCommits: await repoUsesConventionalCommits(cwd, pullRequest.baseRefName),
  });
  if (problems.length > 0) {
    process.stdout.write(contextOutput(pullRequestReport(pullRequest.number, problems)));
  }
});

function countAsPresence(count: number | null): boolean | null {
  return count === null ? null : count > 0;
}

async function repoUsesConventionalCommits(cwd: string, base: string): Promise<boolean | null> {
  const root = (await runOrThrow("git", ["rev-parse", "--show-toplevel"], cwd)).trim();
  for (const file of COMMITLINT_CONFIG_FILES) {
    if (await isPresent(join(root, file))) {
      return true;
    }
  }
  for (const ref of base ? [`origin/${base}`, base] : []) {
    const log = await run("git", ["log", "--first-parent", "--format=%s", "-n", HISTORY_DEPTH, ref], root);
    if (log.code === 0) {
      return usesConventionalCommits(log.stdout.split("\n"));
    }
  }
  return null;
}

async function isPresent(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
