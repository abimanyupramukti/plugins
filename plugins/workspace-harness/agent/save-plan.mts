// PostToolUse hook on ExitPlanMode: saves the approved plan to .context/plans/.
import { findWorkspaceRoot } from "../core/context-dir.mts";
import { savePlan } from "../core/plans.mts";
import { hookCwd, readHookInput, runHook } from "./hook-io.mts";

await runHook("save-plan", async () => {
  const input = await readHookInput();
  if (input.tool_name !== "ExitPlanMode") {
    return;
  }
  const text = planFrom(input.tool_response) ?? planFrom(input.tool_input);
  if (!text) {
    return;
  }
  const session = typeof input.session_id === "string" ? input.session_id : "unknown";
  await savePlan({ workspaceRoot: await findWorkspaceRoot(hookCwd(input)), text, approvedBy: `session ${session}` });
});

function planFrom(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("plan" in value)) {
    return null;
  }
  const plan = (value as { plan: unknown }).plan;
  return typeof plan === "string" && plan.trim() ? plan : null;
}
