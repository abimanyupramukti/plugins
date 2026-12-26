import type { LimitKind, Reply, ToolCall, Transcript, TranscriptEvent, TranscriptReader } from "./events.mts";
import { endsInQuestion } from "./prose.mts";
import { countChecked, MachineActivity, measureRequests, requestSamples, requestScores, rounded, Timeline } from "./requests.mts";
import { inspectSleeps } from "./shell.mts";
import { countAgentCalls } from "./workflow-script.mts";

const DAY_MS = 24 * 60 * 60 * 1000;
const LONG_SESSION_TOOL_CALLS = 30;
const FLAGGED_SESSION_LIMIT = 15;
const PROGRESS_EVERY_FILES = 100;
const SCORES_VERSION = 1;
const SAME_LIMIT_MS = 60 * 60 * 1000;
const SEVERITY = {
  limitHit: 10,
  pollingLoop: 5,
  agentWithoutModel: 2,
  proseQuestion: 2,
  longSessionWithoutTasks: 3,
  sleepMinute: 1,
};

type TimeRange = { since: number; until: number };
type Loop = "main" | "subagent";
type PerLoop<Value> = Record<Loop, Value>;
type SleepTally = { count: number; seconds: number; pollingLoops: number };
type TimedEvent = Extract<TranscriptEvent, { at: number }>;
type SkillSource = "tool" | "command";

type Session = {
  id: string;
  path: string;
  hasMainTranscript: boolean;
  interactive: boolean;
  startedBySession: boolean;
  versions: Set<string>;
  skills: Record<SkillSource, Map<string, number>>;
  sleeps: PerLoop<SleepTally>;
  askUserQuestionCalls: number;
  monitorCalls: PerLoop<number>;
  mainToolCalls: number;
  createdTasks: boolean;
  limits: LimitKind[];
  agentCalls: number;
  agentCallsWithoutModel: number;
  timeline: Timeline;
};

export type ReportOptions = { withText?: boolean };
export type Report = Awaited<ReturnType<typeof buildReport>>;

type MessageUsage = {
  session: Session;
  loop: Loop;
  model: string;
  outputTokens: number;
  effort: string | null;
};

type LimitMoment = { session: Session; limit: LimitKind; at: number };
type TurnEnd = { session: Session; isQuestion: boolean };

class Tally {
  sessions = new Map<string, Session>();
  messages = new Map<string, MessageUsage>();
  turnEnds = new Map<string, TurnEnd>();
  countedIds = new Set<string>();
  limitMoments: LimitMoment[] = [];
  machine = new MachineActivity();
  malformedLines = 0;

  sessionFor({ sessionId, path, isSubagent }: Transcript): Session {
    let session = this.sessions.get(sessionId);
    if (session === undefined) {
      session = {
        id: sessionId,
        path,
        hasMainTranscript: false,
        interactive: false,
        startedBySession: false,
        versions: new Set(),
        skills: { tool: new Map(), command: new Map() },
        sleeps: { main: emptySleeps(), subagent: emptySleeps() },
        askUserQuestionCalls: 0,
        monitorCalls: { main: 0, subagent: 0 },
        mainToolCalls: 0,
        createdTasks: false,
        limits: [],
        agentCalls: 0,
        agentCallsWithoutModel: 0,
        timeline: new Timeline(),
      };
      this.sessions.set(sessionId, session);
    }
    if (!isSubagent && !session.hasMainTranscript) {
      session.path = path;
      session.hasMainTranscript = true;
    }
    return session;
  }

  countsFirstTime(id: string): boolean {
    if (this.countedIds.has(id)) return false;
    this.countedIds.add(id);
    return true;
  }
}

export async function buildReport(reader: TranscriptReader, root: string, days: number, now = Date.now(), { withText = false }: ReportOptions = {}) {
  const since = now - days * DAY_MS;
  const tally = new Tally();
  let files = 0;
  for await (const transcript of reader.transcripts(root, since)) {
    try {
      await scanTranscript(reader, transcript, tally, { since, until: now });
    } catch (error) {
      process.stderr.write(`warning: stopped reading ${transcript.path}: ${(error as Error).message}\n`);
    }
    files += 1;
    if (files % PROGRESS_EVERY_FILES === 0) process.stderr.write(`scanned ${files} files\n`);
  }
  process.stderr.write(`scanned ${files} files in total\n`);
  return summarize(tally, { days, since: new Date(since).toISOString(), until: new Date(now).toISOString() }, withText);
}

async function scanTranscript(reader: TranscriptReader, transcript: Transcript, tally: Tally, window: TimeRange) {
  const loop: Loop = transcript.isSubagent ? "subagent" : "main";
  let askedThisTurn = false;
  for await (const event of reader.events(transcript)) {
    if (event.kind === "malformed") tally.malformedLines += 1;
    else if (event.kind === "startedBySession") tally.sessionFor(transcript).startedBySession ||= loop === "main";
    else if (event.at >= window.since && event.at <= window.until) {
      if (event.kind === "prompt") askedThisTurn = false;
      else if (event.kind === "toolCall" && event.call.tool === "askUser") askedThisTurn = true;
      const session = tally.sessionFor(transcript);
      tally.machine.record(event.at);
      record(event, session, loop, tally);
      recordTiming(event, session, loop, tally);
      if (event.kind === "reply" && loop === "main") recordTurnEnd(event, session, askedThisTurn, tally);
    }
  }
}

function record(event: TimedEvent, session: Session, loop: Loop, tally: Tally) {
  switch (event.kind) {
    case "activity":
      session.interactive ||= event.interactive;
      if (event.harnessVersion !== null) session.versions.add(event.harnessVersion);
      break;
    case "skillCommand":
      if (tally.countsFirstTime(`command:${event.id}`)) increment(session.skills.command, event.name);
      break;
    case "toolCall":
      if (event.call.tool === "taskCreate") session.createdTasks = true;
      if (tally.countsFirstTime(`tool:${event.id}`)) recordToolCall(event.call, session, loop);
      break;
    case "limitHit":
      if (tally.countsFirstTime(`limit:${event.id}`)) recordLimit(event.limit, event.at, session, tally);
      break;
    case "reply":
      recordUsage(event, session, loop, tally);
      break;
  }
}

function recordLimit(limit: LimitKind, at: number, session: Session, tally: Tally) {
  session.limits.push(limit);
  tally.limitMoments.push({ session, limit, at });
}

function recordMainActivity(event: TimedEvent, timeline: Timeline) {
  if (["reply", "toolResult", "interruption", "limitHit"].includes(event.kind)) timeline.mainActivity.push(event.at);
  if (event.kind === "reply" && event.endsTurn) timeline.turnEnds.push(event.at);
}

function countLimitEpisodes(moments: LimitMoment[]): number {
  const lastSeen = new Map<LimitKind, number>();
  let episodes = 0;
  for (const { limit, at } of [...moments].sort((left, right) => left.at - right.at)) {
    if (at - (lastSeen.get(limit) ?? -Infinity) > SAME_LIMIT_MS) episodes += 1;
    lastSeen.set(limit, at);
  }
  return episodes;
}

function recordTiming(event: TimedEvent, session: Session, loop: Loop, tally: Tally) {
  const { timeline } = session;
  if (loop === "main") recordMainActivity(event, timeline);
  if (event.kind === "toolCall" && tally.countsFirstTime(`timing:${event.id}`)) timeline.openCall(event.id, event.call, event.at);
  else if (event.kind === "toolResult") timeline.closeCall(event.id, event.at);
  else if (event.kind === "backgroundDone") timeline.finishBackground(event.id, event.at);
  else if (event.kind === "delegateReport") timeline.delegateReports.push(event.at);
  else if (event.kind === "followUp" && loop === "main" && tally.countsFirstTime(`request:${event.at}`)) {
    timeline.followUps.push({ at: event.at, text: event.text });
  }
  else if (event.kind === "request" && loop === "main" && tally.countsFirstTime(`request:${event.at}`)) {
    timeline.requests.push({ at: event.at, text: event.text });
  } else if (event.kind === "interruption" && loop === "main" && tally.countsFirstTime(`interruption:${event.at}`)) {
    timeline.interruptions.push(event.at);
  }
}

function recordToolCall(call: ToolCall, session: Session, loop: Loop) {
  if (loop === "main") session.mainToolCalls += 1;
  switch (call.tool) {
    case "skill":
      increment(session.skills.tool, call.name);
      break;
    case "shell": {
      const found = inspectSleeps(call.command);
      const sleeps = session.sleeps[loop];
      sleeps.count += found.count;
      sleeps.seconds += found.seconds;
      if (found.pollsInLoop && !call.background) sleeps.pollingLoops += 1;
      break;
    }
    case "workflow": {
      if (call.script === null) break;
      const agents = countAgentCalls(call.script);
      session.agentCalls += agents.calls;
      session.agentCallsWithoutModel += agents.withoutModel;
      break;
    }
    case "askUser":
      session.askUserQuestionCalls += 1;
      break;
    case "monitor":
      session.monitorCalls[loop] += 1;
      break;
  }
}

function recordUsage(reply: Reply, session: Session, loop: Loop, tally: Tally) {
  const known = tally.messages.get(reply.messageId);
  if (known === undefined) {
    const { model, outputTokens, effort } = reply;
    tally.messages.set(reply.messageId, { session, loop, model, outputTokens, effort });
  } else {
    known.outputTokens = Math.max(known.outputTokens, reply.outputTokens);
  }
}

function recordTurnEnd(reply: Reply, session: Session, askedThisTurn: boolean, tally: Tally) {
  if (!reply.endsTurn || reply.text.trim() === "") return;
  const known = tally.turnEnds.get(reply.messageId);
  if (known !== undefined && known.session !== session) return;
  tally.turnEnds.set(reply.messageId, { session, isQuestion: !askedThisTurn && endsInQuestion(reply.text) });
}

function summarize(tally: Tally, window: { days: number; since: string; until: string }, withText: boolean) {
  const all = [...tally.sessions.values()];
  const sessions = all.filter(isUserSession);
  const messages = [...tally.messages.values()].filter((message) => isUserSession(message.session));
  const questions = new Map<Session, number>();
  for (const { session, isQuestion } of tally.turnEnds.values()) {
    if (isQuestion && isUserSession(session)) increment(questions, session);
  }
  const total = (value: (session: Session) => number) => sessions.reduce((sum, session) => sum + value(session), 0);
  const sleepTotals = (loop: Loop): SleepTally => ({
    count: total((session) => session.sleeps[loop].count),
    seconds: total((session) => session.sleeps[loop].seconds),
    pollingLoops: total((session) => session.sleeps[loop].pollingLoops),
  });
  const limits = sessions.flatMap((session) => session.limits);
  const measured = measureRequests(sessions, tally.machine.quietSpans());
  const perHundredRequests = (count: number) => (measured.length === 0 ? null : rounded((100 * count) / measured.length));

  return {
    window,
    scoresVersion: SCORES_VERSION,
    requests: measured.length,
    requestsWithChecks: countChecked(measured),
    scores: {
      ...requestScores(measured),
      limitHitsPer100Requests: perHundredRequests(countLimitEpisodes(tally.limitMoments.filter(({ session }) => isUserSession(session)))),
      proseQuestionsPer100Requests: perHundredRequests(total((session) => questions.get(session) ?? 0)),
      pollingLoopsPer100Requests: perHundredRequests(
        total((session) => session.sleeps.main.pollingLoops + session.sleeps.subagent.pollingLoops),
      ),
    },
    requestSamples: requestSamples(measured, withText),
    sessions: sessions.length,
    headlessSessions: all.length - sessions.length,
    malformedLines: tally.malformedLines,
    harnessVersions: [...new Set(sessions.flatMap((session) => [...session.versions]))].sort(),
    skills: skillLoads(sessions),
    sleeps: { main: sleepTotals("main"), subagent: sleepTotals("subagent") },
    proseQuestions: {
      turnEnds: total((session) => questions.get(session) ?? 0),
      askUserQuestionCalls: total((session) => session.askUserQuestionCalls),
    },
    tasks: {
      longSessionsWithoutTaskCreate: sessions.filter(isLongWithoutTasks).length,
      monitorCalls: {
        main: total((session) => session.monitorCalls.main),
        subagent: total((session) => session.monitorCalls.subagent),
      },
    },
    limitHits: { total: limits.length, byLimit: countBy(limits) },
    workflowAgents: {
      calls: total((session) => session.agentCalls),
      withoutModel: total((session) => session.agentCallsWithoutModel),
    },
    models: modelUsage(messages),
    flaggedSessions: flagged(sessions, questions),
  };
}

function isUserSession({ interactive, startedBySession }: Session): boolean {
  return interactive && !startedBySession;
}

function skillLoads(sessions: Session[]) {
  const totals: Record<SkillSource, Map<string, number>> = { tool: new Map(), command: new Map() };
  for (const session of sessions) {
    for (const source of ["tool", "command"] as const) {
      for (const [name, count] of session.skills[source]) increment(totals[source], name, count);
    }
  }
  const namespaced = [...totals.command.keys()].filter((name) => name.includes(":"));
  const names = [...new Set([...totals.tool.keys(), ...namespaced])].sort();
  return Object.fromEntries(
    names.map((name) => [name, { tool: totals.tool.get(name) ?? 0, command: totals.command.get(name) ?? 0 }]),
  );
}

function modelUsage(messages: MessageUsage[]) {
  const outputTokens: PerLoop<Record<string, number>> = { main: {}, subagent: {} };
  for (const { loop, model, outputTokens: tokens } of messages) {
    outputTokens[loop][model] = (outputTokens[loop][model] ?? 0) + tokens;
  }
  const efforts = messages.flatMap((message) => message.effort ?? []);
  return { outputTokens, messagesByEffort: efforts.length === 0 ? null : countBy(efforts) };
}

function isLongWithoutTasks(session: Session): boolean {
  return session.mainToolCalls >= LONG_SESSION_TOOL_CALLS && !session.createdTasks;
}

function flagged(sessions: Session[], questions: Map<Session, number>) {
  return sessions
    .map((session) => ({ session, ...assess(session, questions.get(session) ?? 0) }))
    .filter(({ severity }) => severity > 0)
    .sort((left, right) => right.severity - left.severity || left.session.id.localeCompare(right.session.id))
    .slice(0, FLAGGED_SESSION_LIMIT)
    .map(({ session, reasons }) => ({ sessionId: session.id, path: session.path, reasons }));
}

function assess(session: Session, proseQuestions: number) {
  const { main, subagent } = session.sleeps;
  const pollingLoops = main.pollingLoops + subagent.pollingLoops;
  const sleepSeconds = main.seconds + subagent.seconds;
  const findings = [
    { count: session.limits.length, weight: SEVERITY.limitHit, label: "limitHits" },
    { count: pollingLoops, weight: SEVERITY.pollingLoop, label: "pollingLoops" },
    { count: session.agentCallsWithoutModel, weight: SEVERITY.agentWithoutModel, label: "agentsWithoutModel" },
    { count: proseQuestions, weight: SEVERITY.proseQuestion, label: "proseQuestions" },
    { count: sleepSeconds, weight: SEVERITY.sleepMinute / 60, label: "sleepSeconds" },
    {
      count: isLongWithoutTasks(session) ? session.mainToolCalls : 0,
      weight: SEVERITY.longSessionWithoutTasks / Math.max(session.mainToolCalls, 1),
      label: "toolCallsWithoutTaskCreate",
    },
  ].filter(({ count }) => count > 0);
  return {
    severity: findings.reduce((sum, { count, weight }) => sum + count * weight, 0),
    reasons: findings.map(({ label, count }) => `${label}: ${count}`),
  };
}

function emptySleeps(): SleepTally {
  return { count: 0, seconds: 0, pollingLoops: 0 };
}

function increment<Key>(counts: Map<Key, number>, key: Key, by = 1) {
  counts.set(key, (counts.get(key) ?? 0) + by);
}

function countBy(values: string[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) increment(counts, value);
  return Object.fromEntries(counts);
}
