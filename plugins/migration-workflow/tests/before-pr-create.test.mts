import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("../hooks/before-pr-create.mts", import.meta.url));
const PLAN = [
  "# Migration plan: Palette",
  "- Branch prefix: design-system/<slug>",
  "- PR deny patterns: `ABC-\\d+`",
].join("\n");
const GOOD_BODY = "## Evidence\n- Review: style 1 pass, 0 FAILs fixed; correctness vs origin/main: none\n";
let repo = "";

function git(...args: string[]): void {
  const result = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
}

function runHook(command: string): string {
  return runHookOn("Bash", { command });
}

function runHookOn(tool_name: string, tool_input: Record<string, unknown>): string {
  const input = JSON.stringify({ tool_name, tool_input, cwd: repo });
  const env = { ...process.env, PATH: `${join(repo, "bin")}:${process.env.PATH}` };
  const result = spawnSync("node", [HOOK], { input, encoding: "utf8", env });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

before(() => {
  repo = mkdtempSync(join(tmpdir(), "before-pr-create-"));
  git("init", "-q", "-b", "main");
  mkdirSync(join(repo, "docs"));
  writeFileSync(join(repo, "docs", "palette-plan.md"), PLAN);
  writeFileSync(join(repo, "good.md"), GOOD_BODY);
  writeFileSync(join(repo, "leaky.md"), `${GOOD_BODY}Fixes ABC-123.\n`);
  mkdirSync(join(repo, "bin"));
  const openPr = { title: "fix(palette): move the settings colours (#1)", body: GOOD_BODY, headRefName: "design-system/palette-settings" };
  writeFileSync(join(repo, "bin", "gh"), `#!/bin/sh\ncat <<'PR'\n${JSON.stringify(openPr)}\nPR\n`, { mode: 0o755 });
  git("switch", "-q", "-c", "design-system/palette-settings");
});

after(() => rmSync(repo, { recursive: true, force: true }));

test("blocks a migration PR whose body names a private tracker id", () => {
  const output = JSON.parse(runHook('gh pr create --base main --title "fix(palette): move the settings colours (#1)" --body-file leaky.md'));
  assert.equal(output.hookSpecificOutput.permissionDecision, "deny");
  assert.match(output.hookSpecificOutput.permissionDecisionReason, /ABC-123/);
});

test("blocks a migration PR title without its stack position", () => {
  const output = JSON.parse(runHook('gh pr create --title "fix(palette): move the settings colours" --body-file good.md'));
  assert.match(output.hookSpecificOutput.permissionDecisionReason, /\(#N\)/);
});

test("lets a clean migration PR through", () => {
  assert.equal(runHook('gh pr create --title "fix(palette): move the settings colours (#1)" --body-file good.md'), "");
});

test("stays out of branches that aren't migration branches", () => {
  assert.equal(runHook('gh pr create --head fix/typo --title "fix typo" --body-file leaky.md'), "");
});

test("stays quiet when the command can't be read", () => {
  assert.equal(runHook('gh pr create --title x --body "$(cat leaky.md)"'), "");
  assert.equal(runHook("gh pr create --fill"), "");
  assert.equal(runHook("git status"), "");
});

const T3_CREATE = "mcp__t3-code__pull_request_create";
const T3_UPDATE = "mcp__t3-code__pull_request_update";
const GOOD_TITLE = "fix(palette): move the settings colours (#1)";
const LEAKY_BODY = `${GOOD_BODY}Fixes ABC-123.\n`;

test("blocks a leaky migration PR opened with the T3 tool", () => {
  assert.match(runHookOn(T3_CREATE, { title: GOOD_TITLE, body: LEAKY_BODY }), /ABC-123/);
});

test("lets a clean migration PR opened with the T3 tool through", () => {
  assert.equal(runHookOn(T3_CREATE, { title: GOOD_TITLE, body: GOOD_BODY }), "");
});

test("blocks a T3 update that changes only the body", () => {
  assert.match(runHookOn(T3_UPDATE, { number: 7, body: LEAKY_BODY }), /ABC-123/);
});

test("ignores a T3 update that changes no text", () => {
  assert.equal(runHookOn(T3_UPDATE, { number: 7, addLabels: ["bug"] }), "");
});
