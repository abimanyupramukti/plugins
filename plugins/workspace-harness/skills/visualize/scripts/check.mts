import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { activePlan, claimWording, recordFingerprint, runChecks, workFingerprint } from "../../../core/checks.mts";
import { writePlanPage } from "../../../core/visualize.mts";

const template = join(dirname(fileURLToPath(import.meta.url)), "..", "template.html");
const cwd = process.cwd();
const plan = process.argv[2] ? resolve(cwd, process.argv[2]) : await activePlan(cwd);

if (!plan) {
  console.error("No tracked plan: no .progress.json in .context/plans/. Pass a plan file path.");
  process.exit(1);
}

const report = await runChecks(cwd, plan);
await recordFingerprint(plan, await workFingerprint(cwd, plan));
for (const outcome of report.outcomes) {
  const mark = outcome.after === "done" ? "pass" : "FAIL";
  console.log(`${mark} ${outcome.id} ${outcome.title}${outcome.falseClaim ? ` (was ${claimWording(outcome)})` : ""}`);
  if (outcome.after !== "done") {
    console.log(outcome.output.replace(/^/gm, "     "));
  }
}
if (report.outcomes.length === 0) {
  console.log("No step has a command to run.");
}
for (const file of report.drift) {
  console.log(`drift ${file}`);
}
console.log(await writePlanPage(cwd, plan, template));
