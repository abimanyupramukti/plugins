import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assemblePlanTemplate } from "../core/assemble.mts";
import { buildPlanPage, renderPage } from "../core/visualize.mts";

const HERE = dirname(fileURLToPath(import.meta.url));
const BASELINE_TEMPLATE = join(HERE, "fixtures", "golden-plan-template.html");

async function buildFixturePage(template: string): Promise<string> {
  const cwd = join(await mkdtemp(join(tmpdir(), "golden-")), "golden-repo");
  const plans = join(cwd, ".context", "plans");
  await mkdir(plans, { recursive: true });
  const planPath = join(plans, "2026-11-13-golden.md");
  await copyFile(join(HERE, "fixtures", "golden-plan.md"), planPath);
  await copyFile(join(HERE, "fixtures", "golden-plan.progress.json"), join(plans, "2026-11-13-golden.progress.json"));
  return renderPage(template, await buildPlanPage(cwd, planPath)).replaceAll(cwd, "<cwd>");
}

test("a plan page built from the live template equals the golden page byte for byte", async () => {
  const baseline = await buildFixturePage(await readFile(BASELINE_TEMPLATE, "utf8"));
  const live = await buildFixturePage(await assemblePlanTemplate());
  assert.ok(baseline.includes("Golden plan for the plan page"));
  assert.equal(live, baseline);
});
