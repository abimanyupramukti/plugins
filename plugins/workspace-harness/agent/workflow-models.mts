import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { hasAgentCallWithoutModel } from "../core/workflow-models.mts";
import { type HookInput, hookCwd, readHookInput, runHook } from "./hook-io.mts";

const REASON =
  "Set model and effort on each agent() call: haiku for collecting, sonnet for finding, implementing and judging, opus for verifying and synthesis, unless your instructions map these differently. Add `// model: inherit on purpose` only when every stage needs the session's model.";

await runHook("workflow-models", async () => {
  const input = await readHookInput();
  if (input.tool_name !== "Workflow") {
    return;
  }
  const script = await workflowScript(input);
  if (script !== null && hasAgentCallWithoutModel(script)) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: REASON },
      }),
    );
  }
});

async function workflowScript(input: HookInput): Promise<string | null> {
  const { script, scriptPath } = (input.tool_input ?? {}) as Record<string, unknown>;
  if (typeof scriptPath === "string" && scriptPath) {
    return readFile(resolve(hookCwd(input), scriptPath), "utf8").catch(() => null);
  }
  return typeof script === "string" ? script : null;
}
