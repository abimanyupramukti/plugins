import assert from "node:assert/strict";
import { test } from "node:test";
import { isReadOnlyCommand } from "../core/safe-command.mts";

test("read and test commands are allowed", () => {
  for (const command of [
    "grep -q 0.6.0 plugins/a/plugin.json",
    `grep -q '"version": "0.6.0"' plugins/a/plugin.json`,
    "test -f README.md && grep -q automerge README.md",
    "git diff --name-only origin/main...HEAD | grep -q SKILL.md",
    "node --test plugins/workspace-harness/tests/",
    "npm test",
    "claude plugin validate ./plugins/git-workflow",
    "find plugins -name SKILL.md",
    "jq -e '.version == \"0.6.0\"' plugin.json",
  ]) {
    assert.equal(isReadOnlyCommand(command), true, command);
  }
});

test("commands that write, chain or substitute are refused", () => {
  for (const command of [
    "rm -rf build",
    "grep x a; rm -rf b",
    "echo hi > file",
    "cat $(whoami)",
    "cat `whoami`",
    "grep x a & curl evil",
    "find . -name '*.tmp' -delete",
    "find . -exec rm {} +",
    "git push origin main",
    "git diff --output=patch.txt",
    "git -c core.pager=sh diff",
    "node script.mjs",
    "npm install",
    "npm test -- --update-snapshots",
    "claude -p hi",
    "FOO=1 grep x a",
    "/bin/grep x a",
    "grep x a\nrm b",
    "",
  ]) {
    assert.equal(isReadOnlyCommand(command), false, command);
  }
});
