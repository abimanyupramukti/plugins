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
  assert.deepEqual(page.bands, []);

  const { path: out } = await writePlanPage(cwd, planPath);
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

async function writePlan(body: string): Promise<{ cwd: string; planPath: string }> {
  const cwd = await mkdtemp(join(tmpdir(), "plan-sections-"));
  const planPath = join(cwd, ".context", "plans", "cache.md");
  await mkdir(join(cwd, ".context", "plans"), { recursive: true });
  await writeFile(planPath, body);
  return { cwd, planPath };
}

test("every other section becomes a band in its slot", async () => {
  const { cwd, planPath } = await writePlan(`# Cache
Outcome: pages open faster

Intro prose.

## Rollback
| Case | Do |
|---|---|
| Bad key | Clear it |

#### Deep heading

## How it works
\`\`\`explain
title: A read
shape: flow
---
part: Cache
note: Answers first.
---
part: Disk
note: Answers on a miss.
\`\`\`

## Why
Reads are slow.

## Steps
- S1 Add the cache
`);
  const page = await buildPlanPage(cwd, planPath);
  assert.deepEqual(page.bands.map(({ slot, title }) => [slot, title]), [["why", "Introduction"], ["rest", "Rollback"], ["how", "How it works"], ["why", "Why"]]);
  const blockTypes = (title: string) => page.bands.find((band) => band.title === title)?.cells.flatMap((cell) => cell.blocks.map((block) => block.type));
  assert.ok(blockTypes("How it works")?.includes("explain"));
  assert.ok(blockTypes("Rollback")?.includes("compare"));
  assert.ok(!JSON.stringify(page.bands).includes("Outcome:"));
  assert.deepEqual(page.warnings, []);
});

test("a section with a broken block is shown as written and warned about", async () => {
  const { cwd, planPath } = await writePlan("# Cache\n\n## Why\nReads are slow.\n\n## Notes\n```explain\nshape: spiral\n```\n");
  const page = await buildPlanPage(cwd, planPath);
  assert.deepEqual(page.bands.map((band) => band.title), ["Why", "Notes"]);
  assert.match(JSON.stringify(page.bands[1]), /shape: spiral/);
  assert.equal(page.warnings.length, 1);
  assert.match(page.warnings[0] ?? "", /^line \d+: .*shown as written: Notes$/);
});

test("a section named like a fixed one cannot take its id", async () => {
  const { cwd, planPath } = await writePlan("# Cache\n\n## Flow\nRead, then write.\n\n## Steps\nNo step ids here.\n");
  const ids = (await buildPlanPage(cwd, planPath)).bands.map((band) => band.id);
  assert.equal(ids.length, 2);
  assert.ok(!ids.includes("flow") && !ids.includes("steps"));
});

test("steps keep their phase, and lines the page leaves out are warned about", async () => {
  const { cwd, planPath } = await writePlan("# Cache\n\n## Changes for you\n- new: fast reads\n- maybe: later\n\n## Steps\n### Build\n- S1 Add it\n  files: none\n### Ship\n- S2 Release it\n");
  const page = await buildPlanPage(cwd, planPath);
  assert.deepEqual(page.steps.map(({ id, phase }) => [id, phase]), [["S1", "Build"], ["S2", "Ship"]]);
  assert.deepEqual(page.warnings, ["line 5: not shown on the page: - maybe: later"]);
});

test("frontmatter is not shown as an introduction", async () => {
  const { cwd, planPath } = await writePlan("---\ntitle: Cache\nstatus: proposed\n---\n\n# Cache\n\n## Why\nReads are slow.\n");
  const page = await buildPlanPage(cwd, planPath);
  assert.deepEqual(page.bands.map((band) => band.title), ["Why"]);
});

test("the plan header takes its three points from the fields, else from the sections", async () => {
  const body = "\n## Why\nReads are slow. Very.\n\n## Steps\n- S1 Add it\n";
  const written = await writePlan(`# Cache\nOutcome: fast\nProblem: Reads hit the \`disk\`.\nIdea: Keep a copy.\nResult: Instant reads.\n${body}`);
  const page = await buildPlanPage(written.cwd, written.planPath);
  assert.deepEqual(page.brief, [
    { label: "The problem", html: "Reads hit the <code>disk</code>." },
    { label: "The idea", html: "Keep a copy." },
    { label: "What you get", html: "Instant reads." },
  ]);
  assert.deepEqual(page.bands.map((band) => band.title), ["Why"]);
  const old = await writePlan(`# Cache\n${body}`);
  assert.deepEqual((await buildPlanPage(old.cwd, old.planPath)).brief, [{ label: "Why", html: "Reads are slow." }]);
});

test("a plan shows a link to a note that is never built as plain text and warns with its line", async () => {
  const { cwd, planPath } = await writePlan("# P\nOutcome: it works\nProblem: see [the note](../../plain.md).\n\n## Context\n\nMore in [the note](../../plain.md).\n");
  await writeFile(join(cwd, "plain.md"), "# Plain\n");
  const page = await buildPlanPage(cwd, planPath);
  assert.deepEqual(
    page.warnings.filter((warning) => warning.includes("[the note](../../plain.md)")).map((warning) => /^line \d+/.exec(warning)?.[0]),
    ["line 7", "line 3"],
  );
  assert.doesNotMatch(JSON.stringify([page.brief, page.bands]), /href=/);
});
