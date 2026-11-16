import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bashCommand,
  denyOutput,
  findPrCreate,
  isMigrationBranch,
  isPlanFileText,
  parsePrCreateArgs,
  planLintRules,
  prLintArgs,
  splitShellCommands,
} from "../hooks/pr-lint-rules.mts";

test("bashCommand reads the command of a Bash call only", () => {
  assert.equal(bashCommand({ tool_name: "Bash", tool_input: { command: "gh pr create" } }), "gh pr create");
  assert.equal(bashCommand({ tool_name: "Write", tool_input: { command: "gh pr create" } }), null);
});

test("splitShellCommands keeps quoted text whole and splits on operators", () => {
  assert.deepEqual(splitShellCommands(`cd repo && gh pr create --title "fix: a; b (#2)" --body 'x | y'`), [
    ["cd", "repo"],
    ["gh", "pr", "create", "--title", "fix: a; b (#2)", "--body", "x | y"],
  ]);
  assert.deepEqual(splitShellCommands(`gh pr create --title "say \\"hi\\""`), [["gh", "pr", "create", "--title", 'say "hi"']]);
  assert.deepEqual(splitShellCommands("git push -u origin HEAD; gh pr create -t x -F body.md"), [
    ["git", "push", "-u", "origin", "HEAD"],
    ["gh", "pr", "create", "-t", "x", "-F", "body.md"],
  ]);
});

test("splitShellCommands gives up on text it can't read safely", () => {
  for (const command of [
    'gh pr create --title x --body "$(cat body.md)"',
    "gh pr create --title x --body `cat body.md`",
    'gh pr create --title "$TITLE" --body-file b.md',
    "gh pr create --title x --body-file b.md 2>/dev/null",
    "gh pr create --title 'unclosed",
  ]) {
    assert.equal(splitShellCommands(command), null, command);
  }
});

test("findPrCreate finds gh pr create after env assignments, in any subcommand", () => {
  assert.deepEqual(findPrCreate([["git", "push"], ["GH_HOST=x", "gh", "pr", "create", "--fill"]]), ["--fill"]);
  assert.equal(findPrCreate([["gh", "pr", "edit", "3"]]), null);
  assert.equal(findPrCreate([["echo", "gh", "pr", "create"]]), null);
});

test("parsePrCreateArgs reads long, short and = forms", () => {
  assert.deepEqual(parsePrCreateArgs(["--base", "main", "--title", "T", "--body-file", "b.md", "--head", "x/y"]), {
    title: "T",
    body: null,
    bodyFile: "b.md",
    head: "x/y",
    fill: false,
  });
  assert.deepEqual(parsePrCreateArgs(["-t", "T", "-b", "B", "-H", "h"]), { title: "T", body: "B", bodyFile: null, head: "h", fill: false });
  assert.deepEqual(parsePrCreateArgs(["--title=T", "--body=B"]), { title: "T", body: "B", bodyFile: null, head: null, fill: false });
  assert.equal(parsePrCreateArgs(["--fill"]).fill, true);
});

test("isPlanFileText needs the plan title on the first line", () => {
  assert.equal(isPlanFileText("\n# Migration plan: Palette\nUpdated 2026-11-01."), true);
  assert.equal(isPlanFileText("# Notes\n# Migration plan: Palette"), false);
});

const PLAN = [
  "# Migration plan: Palette",
  "## Project facts",
  "- Branch prefix: design-system/<slug>",
  "- PR deny patterns: `ABC-\\d+` `tracker\\.example/` (private refs, rejected in shared places)",
].join("\n");

test("planLintRules reads the branch prefix and backticked deny patterns", () => {
  assert.deepEqual(planLintRules([PLAN]), { prefixes: ["design-system/"], deny: ["ABC-\\d+", "tracker\\.example/"] });
});

test("planLintRules accepts the older Private-ref line and skips placeholders and bad patterns", () => {
  const older = "# Migration plan: Fonts\n- Private-ref patterns (rejected in shared places): `XYZ-\\d+` `([`\n- Branch prefix: `fonts/`";
  assert.deepEqual(planLintRules([older]), { prefixes: ["fonts/"], deny: ["XYZ-\\d+"] });
  const template = "# Migration plan: <name>\n- Branch prefix: <prefix>/<slug>\n- PR deny patterns: <each regex in backticks, e.g. `<id>`>";
  assert.deepEqual(planLintRules([template]), { prefixes: [], deny: [] });
});

test("planLintRules merges every plan file found", () => {
  const second = "# Migration plan: Fonts\n- Branch prefix: fonts/<slug>\n- PR deny patterns: `FNT-\\d+`";
  assert.deepEqual(planLintRules([PLAN, second]), {
    prefixes: ["design-system/", "fonts/"],
    deny: ["ABC-\\d+", "tracker\\.example/", "FNT-\\d+"],
  });
});

test("isMigrationBranch needs a matching prefix", () => {
  assert.equal(isMigrationBranch("design-system/palette-settings", ["design-system/"]), true);
  assert.equal(isMigrationBranch("fix/typo", ["design-system/"]), false);
  assert.equal(isMigrationBranch("anything", []), false);
});

test("prLintArgs passes the title, stdin body and each deny pattern", () => {
  assert.deepEqual(prLintArgs("T", ["a", "b"]), ["--title", "T", "--body-file", "-", "--deny", "a", "--deny", "b"]);
});

test("denyOutput blocks the call with the lint output", () => {
  const output = JSON.parse(denyOutput("pr-lint: FAIL\n  - line 3: private\n"));
  assert.equal(output.hookSpecificOutput.hookEventName, "PreToolUse");
  assert.equal(output.hookSpecificOutput.permissionDecision, "deny");
  assert.match(output.hookSpecificOutput.permissionDecisionReason, /line 3: private/);
});
