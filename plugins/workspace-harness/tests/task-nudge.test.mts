import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTaskState, recordToolCall, stateFileName, UNTRACKED } from "../core/task-nudge.mts";

function nudgedCalls(toolNames: readonly string[]): number[] {
  let state = UNTRACKED;
  return toolNames.flatMap((toolName, index) => {
    const result = recordToolCall(state, toolName);
    state = result.state;
    return result.nudge ? [index + 1] : [];
  });
}

const bash = (count: number): string[] => Array<string>(count).fill("Bash");

const sessions: ReadonlyArray<readonly [string, string[], number[]]> = [
  ["a short session", bash(29), []],
  ["a long untracked session", bash(180), [30, 80, 130, 180]],
  ["a session that creates a task early", [...bash(5), "TaskCreate", ...bash(200)], []],
  ["a session that creates a task after the first nudge", [...bash(30), "TaskCreate", ...bash(200)], [30]],
];

for (const [name, toolNames, expected] of sessions) {
  test(`nudges ${name} at the right calls`, () => {
    assert.deepEqual(nudgedCalls(toolNames), expected);
  });
}

const stored: ReadonlyArray<readonly [string, string, number, boolean]> = [
  ["saved state", '{"calls":4,"tracked":true}', 4, true],
  ["truncated file", '{"calls":4', 0, false],
  ["empty file", "", 0, false],
  ["null", "null", 0, false],
  ["wrong shape", '{"calls":"4"}', 0, false],
];

for (const [name, json, calls, tracked] of stored) {
  test(`reads a ${name}`, () => {
    assert.deepEqual(parseTaskState(json), { calls, tracked });
  });
}

test("keeps a session id from escaping the state directory", () => {
  assert.equal(stateFileName("../../etc/passwd"), "______etc_passwd.json");
});
