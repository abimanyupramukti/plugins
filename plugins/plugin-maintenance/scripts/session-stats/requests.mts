import { isCheck } from "./checks.mts";
import type { ToolCall } from "./events.mts";

const SHORTEST_CHECK_MS = 10_000;
const MINUTE_MS = 60_000;
const QUIET_MACHINE_MS = 120 * MINUTE_MS;
const CHECK_ROUND_LIMIT = 5;
const SLOWEST_LIMIT = 10;
const FOLLOW_UP_SAMPLE = 40;
const EXCERPT_LENGTH = 240;

export type Span = { start: number; end: number };
type Check = Span & { background: boolean };
type OpenCall = { start: number; kind: "check" | "question"; background: boolean };

export type Request = { at: number; text: string };

export class Timeline {
  requests: Request[] = [];
  followUps: Request[] = [];
  mainActivity: number[] = [];
  turnEnds: number[] = [];
  delegateReports: number[] = [];
  background: Span[] = [];
  checks: Check[] = [];
  questions: Span[] = [];
  interruptions: number[] = [];
  private openCalls = new Map<string, OpenCall>();
  private callStarts = new Map<string, number>();

  openCall(id: string, call: ToolCall, at: number) {
    this.callStarts.set(id, at);
    if (call.tool === "askUser" || call.tool === "askPlanApproval") this.openCalls.set(id, { start: at, kind: "question", background: false });
    else if (call.tool === "shell" && isCheck(call.command)) {
      this.openCalls.set(id, { start: at, kind: "check", background: call.background });
    }
  }

  closeCall(id: string, at: number) {
    const open = this.openCalls.get(id);
    if (open === undefined) return;
    this.openCalls.delete(id);
    const span = { start: open.start, end: at };
    if (open.kind === "question") this.questions.push(span);
    else this.checks.push({ ...span, background: open.background });
  }

  finishBackground(id: string, at: number) {
    const start = this.callStarts.get(id);
    if (start !== undefined) this.background.push({ start, end: at });
  }
}

type MeasuredRequest = {
  sessionId: string;
  path: string;
  request: Request;
  next: Request | null;
  waitMinutes: number;
  questionMinutes: number;
  checkMinutes: number;
  checkRounds: number;
  interrupted: boolean;
};

export type TimedSession = { id: string; path: string; timeline: Timeline };

export class MachineActivity {
  private minutes = new Set<number>();

  record(at: number) {
    this.minutes.add(Math.floor(at / MINUTE_MS));
  }

  quietSpans(): Span[] {
    const minutes = [...this.minutes].sort((left, right) => left - right);
    return minutes.slice(1).flatMap((minute, index) => {
      const span = { start: (minutes[index] + 1) * MINUTE_MS, end: minute * MINUTE_MS };
      return span.end - span.start >= QUIET_MACHINE_MS ? [span] : [];
    });
  }
}

export function measureRequests(sessions: TimedSession[], quiet: Span[]): MeasuredRequest[] {
  return sessions.flatMap(({ id, path, timeline }) => {
    const requests = [...timeline.requests].sort(byTime);
    const messages = [...timeline.requests, ...timeline.followUps].sort(byTime);
    const idle = idleSpans(timeline);
    return requests.flatMap((request, index) => {
      const window = { start: request.at, end: requests[index + 1]?.at ?? Infinity };
      const finishedAt = timeline.mainActivity.reduce((last, at) => (isInside(at, window) ? Math.max(last, at) : last), 0);
      if (finishedAt === 0) return [];
      const working = { start: request.at, end: finishedAt };
      const questionMs = coveredMs(timeline.questions, working);
      const notWaitingMs = coveredMs([...timeline.questions, ...idle, ...quiet], working);
      const rounds = timeline.checks.filter((check) => isInside(check.start, window) && isRound(check));
      return {
        sessionId: id,
        path,
        request,
        next: messages.find(({ at }) => at > request.at) ?? null,
        waitMinutes: (finishedAt - request.at - notWaitingMs) / MINUTE_MS,
        questionMinutes: questionMs / MINUTE_MS,
        checkMinutes: coveredMs(rounds.filter((check) => !check.background), working) / MINUTE_MS,
        checkRounds: rounds.length,
        interrupted: timeline.interruptions.some((at) => isInside(at, window)),
      };
    });
  });
}

function idleSpans({ requests, turnEnds, mainActivity, delegateReports, background }: Timeline): Span[] {
  const activity = [...mainActivity, ...requests.map(({ at }) => at)].sort((left, right) => left - right);
  return [...new Set(turnEnds)].flatMap((start) => {
    const end = activity[firstIndexAfter(activity, start)];
    if (end === undefined || delegateReports.some((at) => at >= start && at <= end)) return [];
    return uncovered({ start, end }, background);
  });
}

function firstIndexAfter(sorted: number[], moment: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] > moment) high = middle;
    else low = middle + 1;
  }
  return low;
}

function uncovered(span: Span, covers: Span[]): Span[] {
  const gaps: Span[] = [];
  let reached = span.start;
  for (const { start, end } of [...covers].sort((left, right) => left.start - right.start)) {
    if (end <= reached || start >= span.end) continue;
    if (start > reached) gaps.push({ start: reached, end: start });
    reached = end;
  }
  if (reached < span.end) gaps.push({ start: reached, end: span.end });
  return gaps;
}

function byTime(left: Request, right: Request): number {
  return left.at - right.at;
}

export function countChecked(measured: MeasuredRequest[]): number {
  return measured.filter(({ checkRounds }) => checkRounds > 0).length;
}

export function requestScores(measured: MeasuredRequest[]) {
  const waits = measured.map(({ waitMinutes }) => waitMinutes);
  const checked = measured.filter(({ checkRounds }) => checkRounds > 0);
  return {
    medianWaitMinutes: quantile(waits, 0.5),
    p90WaitMinutes: quantile(waits, 0.9),
    questionMinutesPerRequest: mean(measured.map(({ questionMinutes }) => questionMinutes)),
    foregroundCheckMinutesPerRequest: mean(measured.map(({ checkMinutes }) => checkMinutes)),
    checkRoundsPerCheckedRequest: mean(checked.map(({ checkRounds }) => checkRounds)),
    percentCheckedOverRoundLimit: percent(checked, ({ checkRounds }) => checkRounds > CHECK_ROUND_LIMIT),
    percentInterrupted: percent(measured, ({ interrupted }) => interrupted),
  };
}

export function requestSamples(measured: MeasuredRequest[], withText: boolean) {
  const describe = ({ sessionId, path, request, next, waitMinutes, checkRounds }: MeasuredRequest) => ({
    sessionId,
    path,
    askedAt: new Date(request.at).toISOString(),
    waitMinutes: rounded(waitMinutes),
    checkRounds,
    ...(withText ? { asked: excerpt(request), next: next && excerpt(next) } : {}),
  });
  const slowest = [...measured].sort((left, right) => right.waitMinutes - left.waitMinutes).slice(0, SLOWEST_LIMIT);
  const followedUp = measured.filter(({ next }) => next !== null).sort((left, right) => left.request.at - right.request.at);
  return { slowest: slowest.map(describe), followedUp: evenlySpaced(followedUp, FOLLOW_UP_SAMPLE).map(describe) };
}

function isRound({ start, end, background }: Check): boolean {
  return background || end - start >= SHORTEST_CHECK_MS;
}

function isInside(at: number, { start, end }: Span): boolean {
  return at >= start && at < end;
}

function coveredMs(spans: Span[], within: Span): number {
  let covered = 0;
  let reached = within.start;
  for (const { start, end } of [...spans].sort((left, right) => left.start - right.start)) {
    const from = Math.max(start, reached);
    const to = Math.min(end, within.end);
    if (to > from) {
      covered += to - from;
      reached = to;
    }
  }
  return covered;
}

function evenlySpaced<Item>(items: Item[], count: number): Item[] {
  if (items.length <= count) return items;
  return Array.from({ length: count }, (_, index) => items[Math.floor((index * items.length) / count)]);
}

function excerpt({ text }: Request): string {
  return text.replace(/\s+/g, " ").trim().slice(0, EXCERPT_LENGTH);
}

function quantile(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return rounded(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))]);
}

function mean(values: number[]): number | null {
  return values.length === 0 ? null : rounded(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function percent<Item>(items: Item[], matches: (item: Item) => boolean): number | null {
  return items.length === 0 ? null : rounded((100 * items.filter(matches).length) / items.length);
}

export function rounded(value: number): number {
  return Math.round(value * 10) / 10;
}
