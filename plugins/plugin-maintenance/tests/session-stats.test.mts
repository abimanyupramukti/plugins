import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { isCheck } from "../scripts/session-stats/checks.mts";
import { claudeCodeReader } from "../scripts/session-stats/claude-code.mts";
import { compareWithSaved } from "../scripts/session-stats/compare.mts";
import { endsInQuestion } from "../scripts/session-stats/prose.mts";
import { buildReport } from "../scripts/session-stats/report.mts";
import { inspectSleeps } from "../scripts/session-stats/shell.mts";
import { countAgentCalls } from "../scripts/session-stats/workflow-script.mts";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const temporaryRoots: string[] = [];
let nextId = 0;

after(() => Promise.all(temporaryRoots.map((root) => rm(root, { recursive: true, force: true }))));

const daysAgo = (days: number) => new Date(NOW - days * DAY_MS).toISOString();
const freshId = (prefix: string) => `${prefix}-${++nextId}`;

function entry(type: "user" | "assistant", fields: Record<string, unknown> = {}) {
  return { type, uuid: freshId("uuid"), timestamp: daysAgo(1), entrypoint: "t3-code", version: "2.1.0", ...fields };
}

function prompt(content: string, fields: Record<string, unknown> = {}) {
  return entry("user", { message: { content }, ...fields });
}

function reply(
  content: object[],
  { id = freshId("msg"), model = "claude-a", tokens = 10, stop = "tool_use", ...fields } = {},
) {
  const message = { id, model, content, stop_reason: stop, usage: { output_tokens: tokens } };
  return entry("assistant", { effort: "high", message, ...fields });
}

const text = (value: string) => ({ type: "text", text: value });
const toolUse = (name: string, input: object = {}, id = freshId("tool")) => ({ type: "tool_use", id, name, input });
const bash = (command: string, extra: object = {}) => toolUse("Bash", { command, ...extra });
const answer = (value: string, options = {}) => reply([text(value)], { stop: "end_turn", ...options });

function limitMessage(message: string, fields: Record<string, unknown> = {}) {
  return reply([text(message)], { model: "<synthetic>", stop: "stop_sequence", isApiErrorMessage: true, ...fields });
}

async function fixture(files: Record<string, (object | string)[]>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "session-stats-"));
  temporaryRoots.push(root);
  for (const [name, lines] of Object.entries(files)) {
    const path = join(root, name);
    await mkdir(dirname(path), { recursive: true });
    const content = lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join("\n");
    await writeFile(path, `${content}\n`);
    await utimes(path, NOW / 1000, NOW / 1000);
  }
  return root;
}

async function reportFor(files: Record<string, (object | string)[]>, days = 7) {
  return buildReport(claudeCodeReader, await fixture(files), days, NOW);
}

test("counts interactive sessions apart from headless ones and lists their versions", async () => {
  const report = await reportFor({
    "project/a.jsonl": [prompt("hi"), answer("done")],
    "project/b.jsonl": [prompt("hi", { entrypoint: "cli", version: "2.0.0" })],
    "project/c.jsonl": [prompt("hi", { entrypoint: "sdk-cli", version: "9.9.9" }), reply([bash("sleep 5")], { entrypoint: "sdk-cli" })],
  });
  assert.equal(report.sessions, 2);
  assert.equal(report.headlessSessions, 1);
  assert.deepEqual(report.harnessVersions, ["2.0.0", "2.1.0"]);
  assert.equal(report.sleeps.main.count, 0);
});

test("skips entries and files outside the window", async () => {
  const root = await fixture({
    "project/a.jsonl": [prompt("old", { timestamp: daysAgo(10) }), reply([bash("sleep 5")], { timestamp: daysAgo(10) })],
    "project/b.jsonl": [reply([bash("sleep 7")]), reply([bash("sleep 50")], { timestamp: daysAgo(-1) })],
    "project/stale.jsonl": [reply([bash("sleep 100")])],
  });
  const stale = (NOW - 30 * DAY_MS) / 1000;
  await utimes(join(root, "project/stale.jsonl"), stale, stale);
  const report = await buildReport(claudeCodeReader, root, 7, NOW);
  assert.equal(report.sessions, 1);
  assert.equal(report.sleeps.main.seconds, 7);
});

test("counts malformed lines and keeps reading", async () => {
  const report = await reportFor({
    "project/a.jsonl": ["{not json", "[1, 2]", "", reply([bash("sleep 3")]), '{"type":"assis'],
  });
  assert.equal(report.malformedLines, 3);
  assert.equal(report.sleeps.main.seconds, 3);
});

test("keeps a line holding Unicode line separators whole", async () => {
  const report = await reportFor({ "project/a.jsonl": [prompt("one two three")] });
  assert.equal(report.malformedLines, 0);
  assert.equal(report.sessions, 1);
});

test("counts a symlinked file and directory once", async () => {
  const root = await fixture({ "project/a.jsonl": [reply([bash("sleep 3")], { id: "" })] });
  await symlink(join(root, "project"), join(root, "linked-project"));
  await symlink(join(root, "project/a.jsonl"), join(root, "project/b.jsonl"));
  const report = await buildReport(claudeCodeReader, root, 7, NOW);
  assert.equal(report.sessions, 1);
  assert.equal(report.sleeps.main.seconds, 3);
});

test("sums usage once per message id, across lines and forked files", async () => {
  const first = reply([text("a")], { id: "shared", tokens: 40 });
  const second = reply([toolUse("Monitor", {}, "monitor-1")], { id: "shared", tokens: 40 });
  const report = await reportFor({
    "project/a.jsonl": [first, second],
    "project/fork.jsonl": [first, second, reply([text("b")], { model: "claude-b", tokens: 5 })],
    "project/a/subagents/agent-1.jsonl": [reply([text("c"), toolUse("Monitor", {}, "monitor-2")], { tokens: 7, effort: "low" })],
  });
  assert.deepEqual(report.models.outputTokens, {
    main: { "claude-a": 40, "claude-b": 5 },
    subagent: { "claude-a": 7 },
  });
  assert.deepEqual(report.models.messagesByEffort, { high: 2, low: 1 });
  assert.deepEqual(report.tasks.monitorCalls, { main: 1, subagent: 1 });
});

test("reports null effort when transcripts record none", async () => {
  const report = await reportFor({ "project/a.jsonl": [reply([text("a")], { effort: undefined })] });
  assert.equal(report.models.messagesByEffort, null);
});

test("counts skill loads from the Skill tool and from commands separately", async () => {
  const command = (name: string) => `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>`;
  const styled = prompt(command("swift:style"));
  const report = await reportFor({
    "project/a.jsonl": [
      styled,
      prompt("<command-name>/clear</command-name>"),
      prompt(command("rex")),
      prompt("why does <command-name>/fake:skill</command-name> appear here"),
      reply([toolUse("Skill", { skill: "rex" }), toolUse("Skill", { skill: "swift:style" })]),
    ],
    "project/fork.jsonl": [{ ...styled, uuid: "copy", forkedFrom: { messageUuid: styled.uuid } }],
  });
  assert.deepEqual(report.skills, {
    rex: { tool: 1, command: 1 },
    "swift:style": { tool: 1, command: 1 },
  });
});

test("counts sleeps and foreground polling loops for the main loop and subagents", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      reply([bash("sleep 2; echo ok && sleep 1m")]),
      reply([bash("until curl -s x; do sleep 5; done")]),
      reply([bash("while true; do sleep 5; done", { run_in_background: true })]),
    ],
    "project/a/subagents/workflows/run/agent-1.jsonl": [reply([bash("for i in 1 2; do sleep 4; done")])],
  });
  assert.deepEqual(report.sleeps, {
    main: { count: 4, seconds: 72, pollingLoops: 1 },
    subagent: { count: 1, seconds: 4, pollingLoops: 1 },
  });
});

test("ignores sleep that a shell command only mentions", () => {
  const quiet = [
    "grep -rn 'sleep 5' .",
    'echo "wait; sleep 5"',
    "cat > run.sh <<'EOF'\nsleep 30\nEOF\nls",
    "# sleep 9\nls",
    "man sleep",
  ];
  for (const command of quiet) assert.deepEqual(inspectSleeps(command), { count: 0, seconds: 0, pollsInLoop: false }, command);
  assert.equal(inspectSleeps("for f in *; do cat $f; done\nsleep 2").pollsInLoop, false);
  assert.equal(inspectSleeps("ls; /bin/sleep 12").seconds, 12);
  assert.deepEqual(inspectSleeps("while ! test -f x; do sleep $delay; done"), { count: 0, seconds: 0, pollsInLoop: true });
});

test("counts turns that end in a prose question and AskUserQuestion calls", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      prompt("one"),
      answer("Shall I continue?"),
      prompt("two"),
      reply([toolUse("AskUserQuestion")]),
      prompt("", { message: { content: [{ type: "tool_result" }] } }),
      answer("Anything else?"),
      prompt("three"),
      answer("All done."),
      prompt("four"),
      reply([text("Is this mid-turn?")]),
    ],
    "project/a/subagents/agent-1.jsonl": [answer("Subagent asks?")],
  });
  assert.deepEqual(report.proseQuestions, { turnEnds: 1, askUserQuestionCalls: 1 });
});

test("looks past fenced code and a trailing table for the question mark", () => {
  assert.ok(endsInQuestion("Merge now?\n\n```sh\ngit merge\n```"));
  assert.ok(endsInQuestion("**Merge now?**\n\n| a | b |\n|---|---|\n| 1 | 2? |\n"));
  assert.ok(!endsInQuestion("Done.\n\n| q |\n|---|\n| why? |"));
  assert.ok(!endsInQuestion("Done.\n\n```\nwhat?\n```"));
});

test("counts long sessions that never create a task", async () => {
  const calls = (count: number) => Array.from({ length: count }, () => reply([toolUse("Read")]));
  const report = await reportFor({
    "project/long.jsonl": calls(30),
    "project/short.jsonl": calls(29),
    "project/tracked.jsonl": [...calls(30), reply([toolUse("TaskCreate")])],
  });
  assert.equal(report.tasks.longSessionsWithoutTaskCreate, 1);
});

test("counts usage limit errors but not talk about limits", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      prompt("You've hit your weekly limit, what does that mean?"),
      answer("The message “You've hit your 5-hour limit” means the usage limit reached."),
      limitMessage("You've hit your 5-hour limit · resets 2am"),
      limitMessage("You've hit your weekly limit · resets Dec 5"),
      limitMessage("You've hit your session limit · resets 2am"),
      limitMessage("Claude AI usage limit reached|1797000000"),
      limitMessage("API Error: Server is temporarily limiting requests (not your usage limit)"),
    ],
  });
  assert.deepEqual(report.limitHits, { total: 4, byLimit: { fiveHour: 1, weekly: 1, session: 1, other: 1 } });
});

test("counts agent calls in Workflow scripts and those without a model", async () => {
  const script = [
    "const note = 'agent(ignored)'; // agent(also ignored)",
    "await agent(`Ask agent( ${items.map((x) => `${x}`)} about model: things`, { label: 'a', model: 'sonnet' })",
    "await agent('p', { schema: { properties: { model: {} } } })",
    "await parallel(items.map((item) => () => agent(prompt(item), { model })))",
    "await agent(item.prompt)",
    "function agent() {}; helper.agent()",
  ].join("\n");
  assert.deepEqual(countAgentCalls(script), { calls: 4, withoutModel: 2 });
  const report = await reportFor({ "project/a.jsonl": [reply([toolUse("Workflow", { script })])] });
  assert.deepEqual(report.workflowAgents, { calls: 4, withoutModel: 2 });
});

test("flags the worst sessions first with ids, paths and reasons but no message text", async () => {
  const report = await reportFor({
    "project/quiet.jsonl": [prompt("secret words"), answer("secret answer.")],
    "project/loop.jsonl": [reply([bash("while true; do sleep 60; done")])],
    "project/limited.jsonl": [limitMessage("You've hit your weekly limit"), answer("secret question?")],
  });
  assert.deepEqual(
    report.flaggedSessions.map(({ sessionId, reasons }) => ({ sessionId, reasons })),
    [
      { sessionId: "limited", reasons: ["limitHits: 1", "proseQuestions: 1"] },
      { sessionId: "loop", reasons: ["pollingLoops: 1", "sleepSeconds: 60"] },
    ],
  );
  assert.ok(report.flaggedSessions[0].path.endsWith("project/limited.jsonl"));
  assert.doesNotMatch(JSON.stringify(report), /secret/);
});

test("flags at most fifteen sessions", async () => {
  const files = Object.fromEntries(
    Array.from({ length: 20 }, (_, index) => [`project/s${index}.jsonl`, [reply([bash("sleep 60")])]]),
  );
  assert.equal((await reportFor(files)).flaggedSessions.length, 15);
});

test("prints JSON from the command line", async () => {
  const root = await fixture({ "project/a.jsonl": [prompt("hi", { timestamp: new Date().toISOString() })] });
  const script = fileURLToPath(new URL("../scripts/session-stats.mts", import.meta.url));
  await utimes(join(root, "project/a.jsonl"), new Date(), new Date());
  const { stdout } = await promisify(execFile)(process.execPath, [script, "--days", "2", "--root", root]);
  const report = JSON.parse(stdout);
  assert.equal(report.window.days, 2);
  assert.equal(report.sessions, 1);
});

const minutesIn = (minutes: number) => new Date(NOW - DAY_MS + minutes * 60_000).toISOString();
const ask = (value: string, minute: number) => prompt(value, { timestamp: minutesIn(minute), promptSource: "sdk" });
const result = (id: string, minute: number) =>
  entry("user", { timestamp: minutesIn(minute), message: { content: [{ type: "tool_result", tool_use_id: id }] } });
const call = (name: string, input: object, id: string, minute: number) =>
  reply([toolUse(name, input, id)], { timestamp: minutesIn(minute) });

test("measures the wait per typed request without the time a question was open", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      ask("one", 0),
      call("AskUserQuestion", {}, "q1", 2),
      result("q1", 12),
      prompt("<task-notification>", { timestamp: minutesIn(13), promptSource: "system" }),
      answer("done", { timestamp: minutesIn(20) }),
      ask("two", 60),
      answer("done", { timestamp: minutesIn(64) }),
    ],
  });
  assert.equal(report.requests, 2);
  assert.equal(report.scores.medianWaitMinutes, 10);
  assert.equal(report.scores.questionMinutesPerRequest, 5);
  assert.deepEqual(report.requestSamples.slowest.map(({ waitMinutes }) => waitMinutes), [10, 4]);
});

test("counts check rounds from subagents and background commands, and skips quick ones", async () => {
  const build = (id: string, minute: number, extra: object = {}) => call("Bash", { command: "swift test", ...extra }, id, minute);
  const report = await reportFor({
    "project/a.jsonl": [
      ask("one", 0),
      build("c1", 1), result("c1", 3),
      build("c2", 4), result("c2", 4),
      build("c3", 5, { run_in_background: true }), result("c3", 5),
      answer("done", { timestamp: minutesIn(9) }),
    ],
    "project/a/subagents/agent-1.jsonl": [build("c4", 6), result("c4", 8)],
  });
  assert.equal(report.scores.checkRoundsPerCheckedRequest, 3);
  assert.equal(report.scores.percentCheckedOverRoundLimit, 0);
  assert.equal(report.scores.foregroundCheckMinutesPerRequest, 4);
});

test("counts a request copied into a forked session once", async () => {
  const history = [ask("one", 0), answer("done", { timestamp: minutesIn(1) })];
  const report = await reportFor({ "project/a.jsonl": history, "project/fork.jsonl": history });
  assert.equal(report.requests, 1);
});

test("counts requests the user interrupted", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      ask("one", 0),
      answer("working", { timestamp: minutesIn(1) }),
      prompt("[Request interrupted by user]", { timestamp: minutesIn(2) }),
      ask("two", 3),
      answer("done", { timestamp: minutesIn(4) }),
    ],
  });
  assert.equal(report.scores.percentInterrupted, 50);
});

test("recognizes checks but not commands that only read or mention them", () => {
  for (const command of ["cd app && xcodebuild test", "npm run test", "./scripts/check.sh", "xq run -- xcodebuild build", "node --test tests/*.mts",
    "make test", "just test", "npx eslint .", "pnpm --filter web test", "pnpm -r build", "node scripts/check.mjs",
    "claude plugin eval plugins/a", '"$ROOT/check.sh" --all']) {
    assert.ok(isCheck(command), command);
  }
  for (const command of ["cat build.sh", "git commit -m 'fix tsc'", "grep -rn xcodebuild .", "cat > run.sh <<'EOF'\nswift test\nEOF", "ls",
    "pip install pytest", "brew install ffmpeg", "xcrun simctl boot X", 'gh pr create --body "Ran\nswift test"']) {
    assert.ok(!isCheck(command), command);
  }
});

test("shows message text only when asked", async () => {
  const root = await fixture({ "project/a.jsonl": [ask("secret words", 0), answer("ok", { timestamp: minutesIn(1) })] });
  assert.doesNotMatch(JSON.stringify(await buildReport(claudeCodeReader, root, 7, NOW)), /secret/);
  const { requestSamples } = await buildReport(claudeCodeReader, root, 7, NOW, { withText: true });
  assert.match(JSON.stringify(requestSamples.slowest), /secret words/);
});

test("compares scores with a saved run and refuses one scored differently", async () => {
  const root = await fixture({ "project/a.jsonl": [ask("one", 0), answer("ok", { timestamp: minutesIn(6) })] });
  const report = await buildReport(claudeCodeReader, root, 7, NOW);
  const saved = join(root, "saved.json");
  await writeFile(saved, JSON.stringify({ ...report, scores: { ...report.scores, medianWaitMinutes: 8 } }));
  const { scores } = await compareWithSaved(saved, report);
  assert.deepEqual(scores.medianWaitMinutes, { before: 8, now: 6, change: -2 });
  await writeFile(saved, JSON.stringify({ ...report, scoresVersion: 0 }));
  await assert.rejects(compareWithSaved(saved, report), /scored differently/);
  await writeFile(saved, JSON.stringify({ ...report, window: { ...report.window, days: 3 } }));
  await assert.rejects(compareWithSaved(saved, report), /covers 3 days/);
});

const derivedFrom = (via: string) => ({ type: "derived-from", sessions: [{ via }] });

test("keeps a compacted session and folds messages sent while the agent works into the running request", async () => {
  const queued = (value: string, minute: number, commandMode = "prompt") => ({
    ...entry("user"),
    type: "attachment",
    timestamp: minutesIn(minute),
    attachment: { type: "queued_command", commandMode, prompt: value },
  });
  const report = await reportFor({
    "project/a.jsonl": [
      derivedFrom("compact"),
      ask("one", 0),
      reply([text("working")], { timestamp: minutesIn(2) }),
      queued("also this", 3),
      queued("<task-notification>", 4, "task-notification"),
      queued('[T3 Code: the agent in T3 thread "x" sent this]', 5),
      answer("done", { timestamp: minutesIn(9) }),
    ],
  });
  assert.deepEqual(report.requestSamples.slowest.map(({ waitMinutes }) => waitMinutes), [9]);
  assert.equal(report.requestSamples.followedUp.length, 1);
});

test("leaves out requests written by agents and sessions started by another session", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      ask("mine", 0),
      answer("waiting", { timestamp: minutesIn(1) }),
      ask('[T3 Code: the agent in T3 thread "x" finished]', 5),
      answer("done", { timestamp: minutesIn(8) }),
    ],
    "project/scripted.jsonl": [derivedFrom("subprocess"), ask("Draw a cat", 0), answer("drawn", { timestamp: minutesIn(1) })],
  });
  assert.equal(report.requests, 1);
  assert.equal(report.scores.medianWaitMinutes, 1);
  assert.equal(report.sessions, 1);
  assert.equal(report.headlessSessions, 1);
});

const notification = (id: string, minute: number) =>
  prompt(`<task-notification>\n<tool-use-id>${id}</tool-use-id>`, { timestamp: minutesIn(minute), promptSource: "system" });
const slowestWaits = (report: Awaited<ReturnType<typeof reportFor>>) =>
  report.requestSamples.slowest.map(({ waitMinutes }) => waitMinutes);

test("counts a gap after a finished turn as waiting only while background work runs", async () => {
  const report = await reportFor({
    "project/idle.jsonl": [
      ask("one", 0),
      answer("done", { timestamp: minutesIn(1) }),
      ask("Continue where you left off. Your last turn stopped", 300),
      answer("done", { timestamp: minutesIn(301) }),
    ],
    "project/background.jsonl": [
      ask("two", 0.5),
      call("Bash", { command: "swift test", run_in_background: true }, "bg", 1),
      result("bg", 1),
      answer("running", { timestamp: minutesIn(2) }),
      notification("bg", 20),
      answer("done", { timestamp: minutesIn(21) }),
    ],
    "project/delegated.jsonl": [
      ask("three", 0.7),
      answer("sent", { timestamp: minutesIn(1.7) }),
      ask("Delegated task node:x finished", 30),
      answer("done", { timestamp: minutesIn(30.7) }),
    ],
  });
  assert.deepEqual(slowestWaits(report), [30, 19.5, 1]);
});

test("counts time a plan waits for approval as question time", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      ask("one", 0),
      call("ExitPlanMode", {}, "plan", 2),
      result("plan", 32),
      answer("done", { timestamp: minutesIn(33) }),
    ],
  });
  assert.deepEqual(slowestWaits(report), [3]);
  assert.equal(report.scores.questionMinutesPerRequest, 30);
});

test("counts one usage limit once however many agents hit it", async () => {
  const hit = (minute: number) => limitMessage("You've hit your weekly limit", { timestamp: minutesIn(minute) });
  const report = await reportFor({
    "project/a.jsonl": [ask("one", 0), hit(1)],
    "project/a/subagents/agent-1.jsonl": [hit(2)],
    "project/a/subagents/agent-2.jsonl": [hit(3), hit(200)],
  });
  assert.equal(report.scores.limitHitsPer100Requests, 200);
  assert.equal(report.limitHits.total, 4);
});

test("keeps a request interrupted before any reply", async () => {
  const report = await reportFor({
    "project/a.jsonl": [
      ask("one", 0),
      prompt("[Request interrupted by user]", { timestamp: minutesIn(0.2) }),
      ask("two", 1),
      answer("done", { timestamp: minutesIn(2) }),
    ],
  });
  assert.equal(report.requests, 2);
  assert.equal(report.scores.percentInterrupted, 50);
});

test("leaves out long stretches in which no session did anything", async () => {
  const asleep = [
    ask("one", 0),
    call("Bash", { command: "ls" }, "slow", 1),
    result("slow", 301),
    answer("done", { timestamp: minutesIn(302) }),
  ];
  assert.deepEqual(slowestWaits(await reportFor({ "project/a.jsonl": asleep })), [3]);
  const busy = [ask("two", 100.5), answer("done", { timestamp: minutesIn(101) }), answer("done", { timestamp: minutesIn(200) })];
  assert.equal(slowestWaits(await reportFor({ "project/a.jsonl": asleep, "project/b.jsonl": busy }))[0], 302);
});
