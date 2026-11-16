import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { applyProgress, buildPlanPage, parsePlan, progressPath, readProgress, readTracker, renderPage, writePlanPage } from "../core/visualize.mts";

const PLAN = `<!-- approved 2026-10-15T14:02:00.000Z by session abc -->

# Add automerge
Outcome: saying "merge it" merges the PR when nothing blocks it.
Type: Suggestion

## Changes for you
- new: "merge it" merges into main
- **stops**: failed checks stop the merge
- maybe: not a valid kind

## Open
- Q1 needs-answer: add it to the harness prompt? → default: yes
- Q2 assumed: recent PRs decide the merge method -> default: follow recent PRs

## Steps
- S1 Write the skill file
  files: plugins/git-workflow/skills/automerge/SKILL.md
  done-when: \`claude plugin validate ./plugins/git-workflow\` passes
  check: auto
- S2 Add the README row
  files: none
  done-when: the user confirms the row reads clearly
  check: manual
`;

test("parses the fixed plan sections", () => {
  const plan = parsePlan(PLAN);
  assert.equal(plan.title, "Add automerge");
  assert.equal(plan.outcome, 'saying "merge it" merges the PR when nothing blocks it.');
  assert.equal(plan.label, "Suggestion");
  assert.equal(plan.approved, "2026-10-15T14:02:00.000Z");
  assert.deepEqual(plan.changes, [
    { kind: "new", text: '"merge it" merges into main' },
    { kind: "stops", text: "failed checks stop the merge" },
  ]);
  assert.deepEqual(plan.open, [
    { id: "Q1", kind: "answer", text: "add it to the harness prompt?", def: "yes" },
    { id: "Q2", kind: "assumed", text: "recent PRs decide the merge method", def: "follow recent PRs" },
  ]);
  assert.deepEqual(plan.steps.map(({ id, files, check, status }) => ({ id, files, check, status })), [
    { id: "S1", files: ["plugins/git-workflow/skills/automerge/SKILL.md"], check: "auto", status: "todo" },
    { id: "S2", files: [], check: "manual", status: "todo" },
  ]);
  assert.equal(plan.steps[0]?.doneWhen, "`claude plugin validate ./plugins/git-workflow` passes");
});

test("a plan without the fixed sections still parses", () => {
  const plan = parsePlan("# Brief\n\nJust prose.\n");
  assert.equal(plan.title, "Brief");
  assert.equal(plan.label, null);
  assert.deepEqual([plan.steps, plan.open, plan.changes], [[], [], []]);
});

test("progress overrides only valid fields", () => {
  const steps = applyProgress(parsePlan(PLAN).steps, {
    steps: { S1: { status: "done", result: "validate passed" }, S2: { status: "bogus" as never, claim: true } },
  });
  assert.equal(steps[0]?.status, "done");
  assert.equal(steps[0]?.result, "validate passed");
  assert.equal(steps[1]?.status, "todo");
  assert.equal(steps[1]?.claim, true);
});

test("progress file sits next to the plan", () => {
  assert.equal(progressPath("/r/.context/plans/2026-10-15-x.md"), "/r/.context/plans/2026-10-15-x.progress.json");
});

test("rendered data cannot close the script tag", () => {
  const html = renderPage("<script>const PLAN = __PLAN_DATA__;</script>", { title: "</script><b>" } as never);
  assert.ok(!html.includes("</script><b>"));
  assert.ok(html.includes("\\u003c/script>"));
});

test("writes a page from the plan and its progress", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "visualize-"));
  const plans = join(cwd, ".context", "plans");
  await mkdir(plans, { recursive: true });
  const planPath = join(plans, "2026-10-15-automerge.md");
  await writeFile(planPath, PLAN);
  await writeFile(progressPath(planPath), JSON.stringify({ updatedAt: "2026-11-13T00:30:00Z", drift: ["a/b.md"], steps: { S1: { status: "fail" } } }));

  const page = await buildPlanPage(cwd, planPath);
  assert.equal(page.file, join(".context", "plans", "2026-10-15-automerge.md"));
  assert.equal(page.updatedAt, "2026-11-13T00:30:00Z");
  assert.deepEqual(page.drift, ["a/b.md"]);
  assert.equal(page.steps[0]?.status, "fail");
  assert.equal(page.text, null);

  const out = await writePlanPage(cwd, planPath);
  assert.equal(out, join(cwd, ".context", "visuals", "2026-10-15-automerge.html"));
  const html = await readFile(out, "utf8");
  assert.ok(!html.includes("__PLAN_DATA__"));
  assert.ok(html.includes('"title":"Add automerge"'));
});

test("malformed progress fields are dropped and unknown ones kept", async () => {
  const dir = await mkdtemp(join(tmpdir(), "progress-"));
  const path = join(dir, "p.progress.json");
  await writeFile(path, JSON.stringify({
    updatedAt: "yesterday-ish",
    steps: { S1: { status: "done" }, S2: "done" },
    drift: "a.md",
    activity: [{ at: "10:00", text: "ok" }, { text: "no time" }],
    flow: { root: "PR state" },
    board: { tracker: "linear", id: "ENG-1" },
  }));
  const progress = await readProgress(path);
  assert.equal(progress.updatedAt, undefined);
  assert.deepEqual(progress.steps, { S1: { status: "done" } });
  assert.equal(progress.drift, undefined);
  assert.deepEqual(progress.activity, [{ at: "10:00", text: "ok" }]);
  assert.equal(progress.flow, undefined);
  assert.deepEqual(progress.board, { tracker: "linear", id: "ENG-1" });
});

async function repoWithTracking(contents: string | null): Promise<string> {
  const cwd = await mkdtemp(join(tmpdir(), "tracking-"));
  if (contents !== null) {
    await mkdir(join(cwd, ".context"), { recursive: true });
    await writeFile(join(cwd, ".context", "tracking.json"), contents);
  }
  return cwd;
}

test("readTracker keeps any tracker name as written", async () => {
  assert.equal(await readTracker(await repoWithTracking(JSON.stringify({ tracker: "GitHub", repo: "o/r" }))), "GitHub");
  assert.equal(await readTracker(await repoWithTracking(JSON.stringify({ tracker: " linear " }))), "linear");
});

test("readTracker falls back to local without a usable tracker name", async () => {
  for (const contents of [null, "{}", "not json", JSON.stringify({ tracker: "" }), JSON.stringify({ tracker: 4 }), JSON.stringify({ tracker: "Local" })]) {
    assert.equal(await readTracker(await repoWithTracking(contents)), "local", String(contents));
  }
});
