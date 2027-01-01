import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const workspace = mkdtempSync(join(tmpdir(), "hook-agents-"));
after(() => rmSync(workspace, { recursive: true, force: true }));

function runAgent(script: string, input: unknown): { stdout: string; status: number | null } {
  const { stdout, status } = spawnSync("node", [fileURLToPath(new URL(`../agent/${script}.mts`, import.meta.url))], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    env: { ...process.env, TMPDIR: workspace },
    encoding: "utf8",
  });
  return { stdout, status };
}

const silent = { stdout: "", status: 0 };

for (const script of ["no-poll-loop", "task-nudge", "workflow-models"]) {
  for (const malformed of ["not json", "", "null", "{}"]) {
    test(`${script} stays silent on ${JSON.stringify(malformed)}`, () => {
      assert.deepEqual(runAgent(script, malformed), silent);
    });
  }
}

const bashInput = (command: string, extra: Record<string, unknown> = {}) => ({ tool_name: "Bash", tool_input: { command, ...extra } });

test("no-poll-loop denies a foreground loop", () => {
  const { stdout } = runAgent("no-poll-loop", bashInput("while true; do sleep 5; done"));
  const output = JSON.parse(stdout).hookSpecificOutput;
  assert.equal(output.permissionDecision, "deny");
  assert.match(output.permissionDecisionReason, /Monitor.*run_in_background: true.*gh run watch/s);
});

test("no-poll-loop allows the same loop in the background", () => {
  assert.deepEqual(runAgent("no-poll-loop", bashInput("while true; do sleep 5; done", { run_in_background: true })), silent);
});

const openEndedWait = "until [ -f out.log ]; do sleep 2; done";

test("no-poll-loop denies a wait that can pass a minute", () => {
  const { stdout } = runAgent("no-poll-loop", bashInput(openEndedWait));
  assert.match(JSON.parse(stdout).hookSpecificOutput.permissionDecisionReason, /more than a minute.*timeout to 60000/s);
});

test("no-poll-loop allows the same wait with a short timeout", () => {
  assert.deepEqual(runAgent("no-poll-loop", bashInput(openEndedWait, { timeout: 60_000 })), silent);
});

test("no-poll-loop allows the same wait in a subagent, which can't end its turn to wait", () => {
  assert.deepEqual(runAgent("no-poll-loop", { ...bashInput(openEndedWait), agent_id: "child" }), silent);
});

test("no-poll-loop allows a Monitor loop", () => {
  const input = { tool_name: "Monitor", tool_input: { command: "until [ -f out.log ]; do sleep 5; done", timeout_ms: 20_000 } };
  assert.deepEqual(runAgent("no-poll-loop", input), silent);
});

test("the polling hook matches Monitor by name, because a Bash-only matcher receives Monitor calls as Bash", () => {
  const { hooks } = JSON.parse(readFileSync(new URL("../hooks/hooks.json", import.meta.url), "utf8"));
  const entry = hooks.PreToolUse.find((each: { hooks: { command: string }[] }) => each.hooks.some(({ command }) => command.includes("no-poll-loop")));
  assert.deepEqual(entry.matcher.split("|").sort(), ["Bash", "Monitor"]);
});

test("task-nudge asks for tasks on the thirtieth call and ignores subagents", () => {
  const call = { session_id: "s/1", tool_name: "Bash" };
  for (let count = 1; count < 30; count += 1) {
    assert.deepEqual(runAgent("task-nudge", call), silent);
  }
  assert.deepEqual(runAgent("task-nudge", { ...call, agent_id: "child" }), silent);
  const { stdout } = runAgent("task-nudge", call);
  assert.match(JSON.parse(stdout).hookSpecificOutput.additionalContext, /TaskCreate/);
  assert.deepEqual(readdirSync(join(workspace, "workspace-harness-task-nudge")), ["s_1.json"]);
});

test("workflow-models denies an inline script without models", () => {
  const { stdout } = runAgent("workflow-models", { tool_name: "Workflow", tool_input: { script: "agent('a')" } });
  assert.equal(JSON.parse(stdout).hookSpecificOutput.permissionDecision, "deny");
});

test("workflow-models reads a script path relative to the working directory", () => {
  writeFileSync(join(workspace, "flow.js"), "agent('a')");
  const { stdout } = runAgent("workflow-models", { tool_name: "Workflow", cwd: workspace, tool_input: { scriptPath: "flow.js" } });
  assert.equal(JSON.parse(stdout).hookSpecificOutput.permissionDecision, "deny");
});

for (const toolInput of [{ name: "saved-workflow" }, { scriptPath: "/nonexistent.js" }, { script: "agent('a', { model: 'haiku' })" }]) {
  test(`workflow-models passes ${JSON.stringify(toolInput)}`, () => {
    assert.deepEqual(runAgent("workflow-models", { tool_name: "Workflow", tool_input: toolInput }), silent);
  });
}

test("the start hook also runs for resumed sessions", () => {
  const { hooks } = JSON.parse(readFileSync(new URL("../hooks/hooks.json", import.meta.url), "utf8"));
  assert.deepEqual(hooks.SessionStart[0].matcher.split("|").sort(), ["clear", "compact", "resume", "startup"]);
});

const writeThroughBash = (path: string, text: string) => ({ ...bashInput(`cat > ${path} <<'EOF'\n${text}\nEOF`), cwd: workspace });

test("block-comments denies a code file written through Bash with a new comment", () => {
  const { stdout } = runAgent("block-comments", writeThroughBash("new.ts", "// adds one\nexport const a = 1;"));
  const output = JSON.parse(stdout).hookSpecificOutput;
  assert.equal(output.permissionDecision, "deny");
  assert.match(output.permissionDecisionReason, /\/\/ adds one/);
});

test("block-comments allows Bash writes that add no comment", () => {
  writeFileSync(join(workspace, "old.ts"), "// kept\nexport const a = 1;");
  assert.deepEqual(runAgent("block-comments", writeThroughBash("old.ts", "// kept\nexport const a = 2;")), silent);
  assert.deepEqual(runAgent("block-comments", writeThroughBash("notes.md", "// a note")), silent);
  assert.deepEqual(runAgent("block-comments", bashInput("git status")), silent);
});

test("the comment hook receives Bash calls", () => {
  const { hooks } = JSON.parse(readFileSync(new URL("../hooks/hooks.json", import.meta.url), "utf8"));
  const entry = hooks.PreToolUse.find((each: { hooks: { command: string }[] }) => each.hooks.some(({ command }) => command.includes("block-comments")));
  assert.ok(entry.matcher.split("|").includes("Bash"));
});
