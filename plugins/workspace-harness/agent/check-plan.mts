import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type CheckReport, activePlan, recordFingerprint, runChecks, workFingerprint } from "../core/checks.mts";
import { readProgress, readTracker, progressPath, writePlanPage } from "../core/visualize.mts";
import { hookCwd, readHookInput, runHook } from "./hook-io.mts";

const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "visualize", "template.html");

await runHook("check-plan", async () => {
  const input = await readHookInput();
  const cwd = hookCwd(input);
  const plan = await activePlan(cwd);
  if (!plan) {
    return;
  }
  const fingerprint = await workFingerprint(cwd, plan);
  if ((await readProgress(progressPath(plan))).lastCheck?.fingerprint === fingerprint) {
    return;
  }
  const report = await runChecks(cwd, plan);
  await recordFingerprint(plan, fingerprint);
  await writePlanPage(cwd, plan, TEMPLATE);

  const reason = blockReason(report, await readTracker(cwd));
  if (reason && input.stop_hook_active !== true) {
    process.stdout.write(JSON.stringify({ decision: "block", reason }));
  }
});

function blockReason(report: CheckReport, tracker: string): string | null {
  const lines: string[] = [];
  for (const outcome of report.outcomes.filter((item) => item.falseClaim)) {
    lines.push(`Step ${outcome.id.replace(/\D/g, "")} (${outcome.id}) was marked done but its check fails: \`${outcome.command}\`\n${outcome.output}`);
  }
  if (report.newDrift.length > 0) {
    lines.push(`Files changed that no step lists: ${report.newDrift.join(", ")}. Add them to a step or say why they changed.`);
  }
  const changed = report.outcomes.filter((item) => item.before !== item.after);
  if (tracker !== "local" && changed.length > 0) {
    lines.push(`Sync the ${tracker} board: ${changed.map((item) => `${item.id} → ${item.after}`).join(", ")}.`);
  }
  return lines.length > 0 ? `Plan checks (workspace-harness):\n${lines.join("\n\n")}` : null;
}
