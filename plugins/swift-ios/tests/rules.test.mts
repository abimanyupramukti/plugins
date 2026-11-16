import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { configCandidates, contextOutput, editedSwiftFile, lintReport, violationLines } from "../hooks/rules.mts";

test("editedSwiftFile returns the Swift file an edit tool changed", () => {
  for (const toolName of ["Edit", "Write", "MultiEdit"]) {
    assert.equal(editedSwiftFile({ tool_name: toolName, tool_input: { file_path: "/repo/App/View.swift" } }, "/repo"), "/repo/App/View.swift");
  }
});

test("editedSwiftFile resolves a relative path against the session directory", () => {
  assert.equal(editedSwiftFile({ tool_name: "Edit", tool_input: { file_path: "App/View.swift" } }, "/repo"), "/repo/App/View.swift");
});

test("editedSwiftFile ignores other files and other tools", () => {
  assert.equal(editedSwiftFile({ tool_name: "Edit", tool_input: { file_path: "/repo/README.md" } }, "/repo"), null);
  assert.equal(editedSwiftFile({ tool_name: "Bash", tool_input: { command: "swift build" } }, "/repo"), null);
  assert.equal(editedSwiftFile({ tool_name: "Edit" }, "/repo"), null);
  assert.equal(editedSwiftFile({ tool_name: "NotebookEdit", tool_input: { file_path: "/repo/a.swift" } }, "/repo"), null);
});

test("configCandidates walks from the file's folder up to the git root, nearest first", () => {
  assert.deepEqual(configCandidates("/repo/App/Views/Card.swift", "/repo"), [
    join("/repo/App/Views", ".swiftlint.yml"),
    join("/repo/App", ".swiftlint.yml"),
    join("/repo", ".swiftlint.yml"),
  ]);
});

test("configCandidates stays inside the repo", () => {
  assert.deepEqual(configCandidates("/repo/Card.swift", "/repo"), [join("/repo", ".swiftlint.yml")]);
  assert.deepEqual(configCandidates("/elsewhere/Card.swift", "/repo"), []);
  assert.deepEqual(configCandidates("/repository/Card.swift", "/repo"), []);
});

test("violationLines keeps SwiftLint's violation lines only", () => {
  const output = [
    "Linting Swift files at paths /repo/Card.swift",
    "/repo/Card.swift:12:9: warning: Force Unwrapping Violation: Force unwrapping should be avoided (force_unwrapping)",
    "/repo/Card.swift:30:1: error: Line Length Violation: Line should be 100 characters or less (line_length)",
    "Done linting! Found 2 violations, 1 serious in 1 file.",
    "",
  ].join("\n");
  assert.deepEqual(violationLines(output), [
    "/repo/Card.swift:12:9: warning: Force Unwrapping Violation: Force unwrapping should be avoided (force_unwrapping)",
    "/repo/Card.swift:30:1: error: Line Length Violation: Line should be 100 characters or less (line_length)",
  ]);
  assert.deepEqual(violationLines("Done linting! Found 0 violations, 0 serious in 1 file."), []);
});

test("lintReport names the config, the count and what to fix", () => {
  const report = lintReport("/repo/Card.swift", "/repo/.swiftlint.yml", ["/repo/Card.swift:12:9: warning: x (force_unwrapping)"]);
  assert.match(report, /^SwiftLint \(\/repo\/\.swiftlint\.yml\) reports 1 violation in \/repo\/Card\.swift:/);
  assert.match(report, /force_unwrapping/);
  assert.match(report, /lines you wrote or changed/);
});

test("contextOutput adds context for the agent without blocking", () => {
  const parsed = JSON.parse(contextOutput("text"));
  assert.deepEqual(parsed, { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "text" } });
});
