import assert from "node:assert/strict";
import { test } from "node:test";
import { detectApp } from "../core/apps.mts";
import { buildHarnessBlock } from "../core/harness-prompt.mts";

const git = { branch: "feat/a", isWorktree: false, isPlaceholderBranch: false, remote: "origin", base: "develop" };

function blockFor(env: Record<string, string>): string {
  return buildHarnessBlock({ app: detectApp(env), cwd: "/repo", workspaceRoot: "/repo", git, skills: new Map() });
}

test("detects T3 Code from its thread id", () => {
  assert.equal(detectApp({ T3CODE_THREAD_ID: "x" }).id, "t3-code");
  assert.equal(detectApp({}).id, "terminal");
  assert.equal(detectApp({ CONDUCTOR_SESSION_ID: "c", T3CODE_THREAD_ID: "x" }).id, "conductor");
});

test("points T3 Code sessions at the T3 Code tools only there", () => {
  assert.match(blockFor({ T3CODE_THREAD_ID: "x" }), /a T3 Code workspace at \/repo[\s\S]*list a T3 Code tool, use it/);
  assert.doesNotMatch(blockFor({}), /T3 Code/);
});

test("names the base branch without naming a tool", () => {
  assert.match(blockFor({}), /against the base branch, develop\./);
  assert.doesNotMatch(blockFor({}), /gh pr create/);
});

test("points a session in a subfolder at the .context directory of the workspace root", () => {
  const block = buildHarnessBlock({ app: detectApp({}), cwd: "/repo/packages/a", workspaceRoot: "/repo", git, skills: new Map() });
  assert.match(block, /You are working in \/repo\/packages\/a\./);
  assert.match(block, /workspace root, \/repo, is ignored/);
  assert.match(block, /<\/repo\/\.context\/shots/);
});
