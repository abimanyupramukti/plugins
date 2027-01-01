import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "workspace-root-")));
after(() => rmSync(scratch, { recursive: true, force: true }));

const repo = join(scratch, "repo");
const subfolder = join(repo, "packages", "a");
mkdirSync(subfolder, { recursive: true });
execFileSync("git", ["init", "-q", repo]);

function runAgent(script: string, input: unknown): string {
  return spawnSync("node", [fileURLToPath(new URL(`../agent/${script}.mts`, import.meta.url))], { input: JSON.stringify(input), encoding: "utf8" }).stdout;
}

test("a session in a subfolder uses the .context directory of the repository root", () => {
  const { additionalContext } = JSON.parse(runAgent("session-start", { cwd: subfolder })).hookSpecificOutput;
  assert.ok(additionalContext.includes(`workspace root, ${repo}, is ignored`));
  assert.ok(existsSync(join(repo, ".context")));
  assert.ok(!existsSync(join(subfolder, ".context")));
});

test("a plan approved in a subfolder is saved at the repository root", () => {
  runAgent("save-plan", { tool_name: "ExitPlanMode", cwd: subfolder, tool_input: { plan: "# Demo" } });
  assert.match(readdirSync(join(repo, ".context", "plans")).join(), /-demo\.md$/);
  assert.ok(!existsSync(join(subfolder, ".context")));
});

test("a folder outside git keeps its own .context directory", () => {
  const plain = join(scratch, "plain");
  mkdirSync(plain);
  runAgent("session-start", { cwd: plain });
  assert.ok(existsSync(join(plain, ".context")));
});
