import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { activePlan, driftFiles, runChecks, runShell, workFingerprint } from "../core/checks.mts";
import { runGit } from "../core/git.mts";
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

test("a failing claimed step is reported as claimed, not marked done", async () => {
  const { cwd, plan } = await setup({ steps: { S1: { claim: true } } });
  const report = await runChecks(cwd, plan, { run: async () => ({ ok: false, output: "nope" }), listChanged: async () => [] });
  assert.equal(report.outcomes[0]?.falseClaim, true);
  const progress = JSON.parse(await readFile(progressPath(plan), "utf8")) as PlanProgress;
  assert.equal(progress.activity?.find((item) => item.text === "Step 1 check failed")?.detail, "It was claimed done before");
});

test("steps past the time budget are skipped and keep their status", async () => {
  const { cwd, plan } = await setup({ steps: { S1: { status: "done" } } });
  const report = await runChecks(cwd, plan, {
    run: async () => ({ ok: false, output: "ran" }),
    listChanged: async () => [],
    budgetMs: 0,
  });
  assert.deepEqual(report.outcomes, []);
  assert.deepEqual(report.skipped, ["S1", "S2"]);
  const progress = JSON.parse(await readFile(progressPath(plan), "utf8")) as PlanProgress;
  assert.equal(progress.steps?.S1?.status, "done");
});

test("a check that times out is skipped, not reported as a false claim", async () => {
  const { cwd, plan } = await setup({ steps: { S1: { status: "done" } } });
  const report = await runChecks(cwd, plan, {
    run: async () => ({ ok: false, output: "partial", timedOut: true }),
    listChanged: async () => [],
  });
  assert.deepEqual(report.outcomes, []);
  assert.deepEqual(report.skipped, ["S1", "S2"]);
  const progress = JSON.parse(await readFile(progressPath(plan), "utf8")) as PlanProgress;
  assert.equal(progress.steps?.S1?.status, "done");
});

test("the shell runner marks a killed command as timed out and says how many lines it cut", async () => {
  const result = await runShell(tmpdir(), "for i in $(seq 1 30); do echo line$i; done; sleep 5", 500);
  assert.equal(result.timedOut, true);
  assert.equal(result.ok, false);
  assert.match(result.output, /^\[10 earlier lines cut\]\nline11\n/);
});

test("commands the allow check refuses are not run and keep their status", async () => {
  const { cwd, plan } = await setup({ steps: { S2: { status: "done" } } });
  const ran: string[] = [];
  const report = await runChecks(cwd, plan, {
    run: async (_cwd, command) => {
      ran.push(command);
      return { ok: true, output: "" };
    },
    listChanged: async () => [],
    allow: (command) => command.startsWith("grep -q"),
  });
  assert.deepEqual(ran, ["grep -q 0.6.0 plugins/a/plugin.json"]);
  assert.deepEqual(report.notAllowed, ["S2"]);
  const progress = JSON.parse(await readFile(progressPath(plan), "utf8")) as PlanProgress;
  assert.equal(progress.steps?.S2?.status, "done");
});

test("editing an untracked file changes the work fingerprint", async () => {
  const { cwd, plan } = await setup();
  execFileSync("git", ["init", "-q"], { cwd });
  await writeFile(join(cwd, "new.ts"), "one");
  const before = await workFingerprint(cwd, plan);
  await writeFile(join(cwd, "new.ts"), "two");
  assert.notEqual(await workFingerprint(cwd, plan), before);
});

test("git output larger than 1 MB is still read", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "big-"));
  execFileSync("git", ["init", "-q"], { cwd });
  await writeFile(join(cwd, "big.txt"), "x\n".repeat(1_000_000));
  execFileSync("git", ["add", "-N", "big.txt"], { cwd });
  assert.ok(((await runGit(cwd, ["diff"])) ?? "").length > 1024 * 1024);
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
