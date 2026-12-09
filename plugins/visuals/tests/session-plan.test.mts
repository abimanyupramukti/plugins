import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionWorkedOnPlan } from "../core/session-plan.mts";

const PLAN = "/repo/.context/plans/2026-11-20-bump.md";

function transcript(...uses: { name: string; input: Record<string, unknown> }[]): string {
  return [
    JSON.stringify({ type: "user", message: { content: "bump it" } }),
    ...uses.map((use) => JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id: "t", ...use }] } })),
  ].join("\n");
}

test("a session that wrote the progress file worked on the plan", () => {
  const text = transcript({ name: "Edit", input: { file_path: "/repo/.context/plans/2026-11-20-bump.progress.json" } });
  assert.equal(sessionWorkedOnPlan(text, PLAN), true);
});

test("a session that wrote the plan worked on it", () => {
  assert.equal(sessionWorkedOnPlan(transcript({ name: "Write", input: { file_path: PLAN } }), PLAN), true);
});

test("a session that ran the plan checks worked on the plan", () => {
  const command = 'node "/home/u/.claude/plugins/cache/m/visuals/0.9.0/scripts/check.mts"';
  assert.equal(sessionWorkedOnPlan(transcript({ name: "Bash", input: { command } }), PLAN), true);
});

test("only reading a plan, or writing another plan, does not count", () => {
  const text = transcript(
    { name: "Read", input: { file_path: PLAN } },
    { name: "Bash", input: { command: "head -20 .context/plans/2026-11-20-bump.md; cat .context/plans/2026-11-20-bump.progress.json" } },
    { name: "Edit", input: { file_path: "/repo/.context/plans/2026-11-21-other.progress.json" } },
  );
  assert.equal(sessionWorkedOnPlan(text, PLAN), false);
});

test("skips lines that are not JSON", () => {
  assert.equal(sessionWorkedOnPlan(`not json\n\n${transcript({ name: "Write", input: { file_path: PLAN } })}`, PLAN), true);
});
