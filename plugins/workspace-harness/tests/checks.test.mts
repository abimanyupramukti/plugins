import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { activePlan, driftFiles, runChecks, runShell } from "../core/checks.mts";
import { type PlanProgress, parsePlan, progressPath } from "../core/visualize.mts";

const PLAN = `# Bump
Outcome: the version is 0.6.0.

## Steps
- S1 Bump the manifest
  files: plugins/a/plugin.json
  done-when: \`grep -q 0.6.0 plugins/a/plugin.json\` succeeds
  check: auto
- S2 Check the notes
  files: notes/
  done-when: all notes mention \`0.6.0\`
  check: auto
  run: grep -rq 0.6.0 notes
- S3 Read the README
  files: none
  done-when: the user confirms \`npm test\` output reads well
  check: manual
`;

async function setup(progress: PlanProgress = {}): Promise<{ cwd: string; plan: string }> {
  const cwd = await mkdtemp(join(tmpdir(), "checks-"));
  await mkdir(join(cwd, ".context", "plans"), { recursive: true });
  const plan = join(cwd, ".context", "plans", "2026-11-13-bump.md");
  await writeFile(plan, PLAN);
  await writeFile(progressPath(plan), JSON.stringify(progress));
  return { cwd, plan };
}

test("only auto steps get a command: a run line, or the single command in done-when", () => {
  const steps = parsePlan(PLAN).steps;
  assert.deepEqual(steps.map((step) => step.run), ["grep -q 0.6.0 plugins/a/plugin.json", "grep -rq 0.6.0 notes", null]);
});

test("a done-when with a single word in backticks is not a command", () => {
  const steps = parsePlan("# X\n\n## Steps\n- S1 A\n  done-when: has `0.6.0`\n  check: auto\n").steps;
  assert.equal(steps[0]?.run, null);
});

test("drift is changed files outside every step and outside .context", () => {
  const steps = parsePlan(PLAN).steps;
  assert.deepEqual(
    driftFiles(["plugins/a/plugin.json", "notes/x.md", ".context/plans/p.md", "README.md", "plugins/b/x.ts"], steps),
    ["README.md", "plugins/b/x.ts"],
  );
});

test("checks set status from the command, keep manual steps and flag false claims", async () => {
  const { cwd, plan } = await setup({ steps: { S1: { status: "done" }, S3: { status: "ask" } }, drift: ["README.md"] });
  const report = await runChecks(cwd, plan, {
    run: async (_cwd, command) => ({ ok: command.startsWith("grep -rq"), output: "nope" }),
    listChanged: async () => ["README.md", "src/new.ts"],
    now: new Date("2026-11-13T10:05:00"),
  });

  assert.deepEqual(report.outcomes.map(({ id, before, after, falseClaim }) => ({ id, before, after, falseClaim })), [
    { id: "S1", before: "done", after: "fail", falseClaim: true },
    { id: "S2", before: "todo", after: "done", falseClaim: false },
  ]);
  assert.deepEqual(report.newDrift, ["src/new.ts"]);

  const progress = JSON.parse(await readFile(progressPath(plan), "utf8")) as PlanProgress;
  assert.equal(progress.steps?.S1?.status, "fail");
  assert.equal(progress.steps?.S1?.result, "Check failed: nope");
  assert.equal(progress.steps?.S2?.proof, "$ grep -rq 0.6.0 notes\nnope");
  assert.equal(progress.steps?.S3?.status, "ask");
  assert.deepEqual(progress.drift, ["README.md", "src/new.ts"]);
  assert.equal(progress.updatedAt, new Date("2026-11-13T10:05:00").toISOString());
  assert.deepEqual(progress.activity?.map((item) => item.text), ["Step 1 check failed", "Step 2 check passed", "File not in plan"]);
});

test("the shell runner reports exit status and output", async () => {
  assert.deepEqual(await runShell(tmpdir(), "echo hi", 5_000), { ok: true, output: "hi" });
  const failed = await runShell(tmpdir(), "echo bad >&2; exit 3", 5_000);
  assert.equal(failed.ok, false);
  assert.equal(failed.output, "bad");
});

test("the active plan is the one with the newest progress file", async () => {
  const { cwd, plan } = await setup();
  await writeFile(join(cwd, ".context", "plans", "2026-11-01-old.md"), PLAN);
  assert.equal(await activePlan(cwd), plan);
  assert.equal(await activePlan(await mkdtemp(join(tmpdir(), "empty-"))), null);
});
