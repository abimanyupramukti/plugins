import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("../hooks/after-commit.mts", import.meta.url));
const WHOLE_FILE = "x".repeat(200_000);
const POINTER = `version https://git-lfs.github.com/spec/v1\noid sha256:${"a".repeat(64)}\nsize 200000\n`;

function commitWithoutLfsSetUp(context: TestContext, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "after-commit-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(root, name), content);
  }
  git(root, "init", "-q");
  git(root, "add", "-A");
  git(root, "-c", "user.name=T", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "add files");
  return root;
}

function git(cwd: string, ...args: string[]): void {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  const result = spawnSync("git", args, { cwd, env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
}

function reportAfterCommit(cwd: string): string {
  const input = JSON.stringify({ tool_name: "Bash", tool_input: { command: "git commit -m x" }, cwd });
  const result = spawnSync("node", [HOOK], { input, encoding: "utf8" });
  assert.equal(result.stderr, "");
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.additionalContext : "";
}

test("after-commit reports a file LFS should hold that was committed whole", (context) => {
  const root = commitWithoutLfsSetUp(context, { ".gitattributes": "*.png filter=lfs\n", "a b.png": WHOLE_FILE, "notes.txt": WHOLE_FILE });
  const report = reportAfterCommit(root);
  assert.match(report, /- a b\.png/);
  assert.doesNotMatch(report, /notes\.txt/);
});

test("after-commit stays quiet for pointers and for repos without LFS", (context) => {
  assert.equal(reportAfterCommit(commitWithoutLfsSetUp(context, { ".gitattributes": "*.png filter=lfs\n", "a.png": POINTER })), "");
  assert.equal(reportAfterCommit(commitWithoutLfsSetUp(context, { "a.png": WHOLE_FILE })), "");
});
