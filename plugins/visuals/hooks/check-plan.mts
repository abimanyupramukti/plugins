import { type CheckReport, activePlan, claimWording, recordFingerprint, runChecks, workFingerprint } from "../core/checks.mts";
import { isReadOnlyCommand } from "../core/safe-command.mts";
import { sessionWorkedOnPlan } from "../core/session-plan.mts";
import { LOCAL_TRACKER, readProgress, readTracker, progressPath, writePlanPage } from "../core/visualize.mts";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hookCwd, readHookInput, runHook } from "./hook-io.mts";

const CHECK_BUDGET_MS = 480_000;
const CHECK_COMMAND = `node "${join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "check.mts")}"`;

await runHook("check-plan", async () => {
  const input = await readHookInput();
  const cwd = hookCwd(input);
  const plan = await activePlan(cwd);
  if (!plan || !(await isThisSessionsPlan(input.transcript_path, plan))) {
    return;
  }
  const fingerprint = await workFingerprint(cwd, plan);
  if ((await readProgress(progressPath(plan))).lastCheck?.fingerprint === fingerprint) {
    return;
  }
  const report = await runChecks(cwd, plan, { budgetMs: CHECK_BUDGET_MS, allow: isReadOnlyCommand });
  await recordFingerprint(plan, fingerprint);
  await writePlanPage(cwd, plan);

  const reason = blockReason(report, await readTracker(cwd));
  if (reason && input.stop_hook_active !== true) {
    process.stdout.write(JSON.stringify({ decision: "block", reason }));
  }
});

async function isThisSessionsPlan(transcriptPath: unknown, plan: string): Promise<boolean> {
  if (typeof transcriptPath !== "string" || !transcriptPath) {
    return true;
  }
  try {
    return sessionWorkedOnPlan(await readFile(transcriptPath, "utf8"), plan);
  } catch {
    return true;
  }
}

function blockReason(report: CheckReport, tracker: string): string | null {
  const lines: string[] = [];
  for (const outcome of report.outcomes.filter((item) => item.falseClaim)) {
    lines.push(`Step ${outcome.id.replace(/\D/g, "")} (${outcome.id}) was ${claimWording(outcome)} but its check fails: \`${outcome.command}\`\n${outcome.output}`);
  }
  if (report.skipped.length > 0) {
    lines.push(`Not checked in time: ${report.skipped.join(", ")}. Run \`${CHECK_COMMAND}\` to check them, as a background command if your agent has one.`);
  }
  if (report.newDrift.length > 0) {
    lines.push(`Files changed that no step lists: ${report.newDrift.join(", ")}. Add them to a step or say why they changed.`);
  }
  const changed = report.outcomes.filter((item) => item.before !== item.after);
  if (tracker !== LOCAL_TRACKER && changed.length > 0) {
    lines.push(`Sync the ${tracker} board: ${changed.map((item) => `${item.id} → ${item.after}`).join(", ")}.`);
  }
  if (lines.length > 0 && report.notAllowed.length > 0) {
    lines.push(`Not run here, the command is not on the read-only list: ${report.notAllowed.join(", ")}. Run \`${CHECK_COMMAND}\` to check them.`);
  }
  return lines.length > 0 ? `Plan checks (visuals):\n${lines.join("\n\n")}` : null;
}
