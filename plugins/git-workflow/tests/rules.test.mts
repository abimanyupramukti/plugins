import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bashCommand,
  commitlintReport,
  contextOutput,
  isCommitCommand,
  isConventionalHeader,
  createdOrEditedPr,
  isPrCreateCommand,
  lfsPaths,
  lfsReport,
  packageJsonHasCommitlint,
  parseLabelCount,
  parsePullRequest,
  pathsStoredWhole,
  pullRequestProblems,
  usesConventionalCommits,
  type PullRequestFacts,
} from "../hooks/rules.mts";

test("bashCommand reads the command of a Bash call only", () => {
  assert.equal(bashCommand({ tool_name: "Bash", tool_input: { command: "git commit -m x" } }), "git commit -m x");
  assert.equal(bashCommand({ tool_name: "Edit", tool_input: { command: "git commit -m x" } }), null);
  assert.equal(bashCommand({ tool_name: "Bash" }), null);
});

test("isCommitCommand finds a commit anywhere in a compound command", () => {
  for (const command of [
    'git commit -m "fix: x"',
    "git add a.ts && git commit -q -F msg.txt",
    "GIT_AUTHOR_DATE=now git commit --amend --no-edit",
    "git -c user.name=A commit -m x",
    "cd repo; git commit -m x",
  ]) {
    assert.equal(isCommitCommand(command), true, command);
  }
});

test("isCommitCommand ignores dry runs and other git commands", () => {
  for (const command of ["git commit --dry-run -m x", "git log --grep commit", "git commit-tree abc", "echo git commit", "git status"]) {
    assert.equal(isCommitCommand(command), false, command);
  }
});

test("isPrCreateCommand finds gh pr create only", () => {
  assert.equal(isPrCreateCommand("git push -u origin HEAD && gh pr create --base main --fill"), true);
  assert.equal(isPrCreateCommand("gh pr view 12"), false);
  assert.equal(isPrCreateCommand("gh pr edit 12 --add-label bug"), false);
});

test("packageJsonHasCommitlint reads the commitlint key", () => {
  assert.equal(packageJsonHasCommitlint('{"commitlint": {"extends": ["@commitlint/config-conventional"]}}'), true);
  assert.equal(packageJsonHasCommitlint('{"name": "app"}'), false);
  assert.equal(packageJsonHasCommitlint("not json"), false);
});

test("isConventionalHeader accepts type, scope and breaking marker", () => {
  for (const subject of ["feat: add tag filter", "fix(list)!: handle empty list", "build(deps): bump lodash"]) {
    assert.equal(isConventionalHeader(subject), true, subject);
  }
  for (const subject of ["Improve reference loading", "Feat: add", "fix:missing space", "Bump lodash"]) {
    assert.equal(isConventionalHeader(subject), false, subject);
  }
});

test("usesConventionalCommits decides from written subjects, not merges", () => {
  const merges = ["Merge pull request #3 from a/b", "Merge pull request #2 from a/c"];
  assert.equal(usesConventionalCommits([...merges, "feat: a", "fix: b", "docs: c", "Tidy d"]), true);
  assert.equal(usesConventionalCommits([...merges, "Add a", "Fix b", "Update c", "Remove d"]), false);
  assert.equal(usesConventionalCommits(["feat: a", "Add b", "fix: c", "Update d"]), null);
  assert.equal(usesConventionalCommits([...merges, "feat: a"]), null);
});

test("parsePullRequest counts assignees and labels", () => {
  const pullRequest = parsePullRequest(
    JSON.stringify({ number: 7, title: "fix: x", assignees: [{ login: "a" }], labels: [], baseRefName: "main" }),
  );
  assert.deepEqual(pullRequest, { number: 7, title: "fix: x", assignees: 1, labels: 0, baseRefName: "main" });
  assert.equal(parsePullRequest("{}"), null);
  assert.equal(parseLabelCount('[{"name":"bug"}]'), 1);
  assert.equal(parseLabelCount("nope"), null);
});

const cleanPullRequest: PullRequestFacts = { number: 9, title: "fix(list): handle empty list", assignees: 1, labels: 1, baseRefName: "main" };

test("pullRequestProblems is empty for a complete PR", () => {
  assert.deepEqual(pullRequestProblems({ pullRequest: cleanPullRequest, repoHasLabels: true, usesConventionalCommits: true }), []);
});

test("pullRequestProblems reports assignee, labels and title", () => {
  const problems = pullRequestProblems({
    pullRequest: { ...cleanPullRequest, title: "Handle empty list", assignees: 0, labels: 0 },
    repoHasLabels: true,
    usesConventionalCommits: true,
  });
  assert.equal(problems.length, 3);
  assert.match(problems[0], /--add-assignee @me/);
  assert.match(problems[1], /gh label list/);
  assert.match(problems[2], /isn't a Conventional Commits header/);
});

test("pullRequestProblems skips checks it cannot decide", () => {
  const problems = pullRequestProblems({
    pullRequest: { ...cleanPullRequest, labels: 0, title: "Handle empty list" },
    repoHasLabels: null,
    usesConventionalCommits: null,
  });
  assert.deepEqual(problems, []);
});

test("pullRequestProblems flags a typed title in a repo without types", () => {
  const problems = pullRequestProblems({ pullRequest: cleanPullRequest, repoHasLabels: false, usesConventionalCommits: false });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /history doesn't use them/);
});

test("reports become PostToolUse context", () => {
  const parsed = JSON.parse(contextOutput(commitlintReport("abc1234", "✖ type must be one of [feat, fix]\n")));
  assert.equal(parsed.hookSpecificOutput.hookEventName, "PostToolUse");
  assert.match(parsed.hookSpecificOutput.additionalContext, /abc1234/);
  assert.match(parsed.hookSpecificOutput.additionalContext, /git commit --amend/);
});

test("createdOrEditedPr reads both gh and the T3 pull request tools", () => {
  assert.deepEqual(createdOrEditedPr({ tool_name: "Bash", tool_input: { command: "gh pr create --fill" } }), { selector: [] });
  assert.equal(createdOrEditedPr({ tool_name: "Bash", tool_input: { command: "gh pr view" } }), null);
  assert.deepEqual(createdOrEditedPr({ tool_name: "mcp__t3-code__pull_request_create", tool_input: { title: "x", head: "feat/a" } }), { selector: ["feat/a"] });
  assert.deepEqual(createdOrEditedPr({ tool_name: "mcp__t3-code__pull_request_update", tool_input: { number: 7 } }), { selector: ["7"] });
  assert.equal(createdOrEditedPr({ tool_name: "mcp__t3-code__pull_request_update", tool_input: { number: 7, repository: "a/b" } }), null);
  assert.equal(createdOrEditedPr({ tool_name: "mcp__t3-code__pull_request_read", tool_input: { number: 7 } }), null);
});

test("lfsPaths keeps the paths whose filter is lfs", () => {
  const output = ["a b.png", "filter", "lfs", "main.ts", "filter", "unspecified", "c.bin", "filter", "other", ""].join("\0");
  assert.deepEqual(lfsPaths(output), ["a b.png"]);
  assert.deepEqual(lfsPaths(""), []);
});

test("pathsStoredWhole skips pointers, symlinks and submodules", () => {
  const output = [
    "100644 blob 1111111  200000\ta b.png",
    "100644 blob 2222222     131\tpointer.png",
    "120000 blob 3333333    5000\tlink.png",
    "160000 commit 4444444       -\tmodule",
    "",
  ].join("\0");
  assert.deepEqual(pathsStoredWhole(output), ["a b.png"]);
});

test("lfsReport names the commit, the files and the repair", () => {
  const report = lfsReport("abc1234", ["a b.png", "c.png"]);
  assert.match(report, /abc1234/);
  assert.match(report, /- a b\.png\n- c\.png/);
  assert.match(report, /git-workflow:manage-lfs §3/);
});
