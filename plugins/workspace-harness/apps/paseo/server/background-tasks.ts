// Reads the commands a Claude session left running in the background, so the Progress tab can show
// what an agent is doing between turns. A command's start is in the transcript as the tool result
// that names its task id, its end is a <task-notification>, and its output streams to a file. A
// command that sends its output to a log of its own with `>` or `tee` is followed through that log.
// Everything here fails soft: a missing or unreadable file just means no detail.
import { open, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import type { BackgroundTask } from "../shared/progress";
import { BuildLogReader } from "./build-log";

/** A subagent transcript to scan, and the label its commands are shown with. */
export interface SubagentSource {
  agentId: string;
  label: string;
}

const MAX_FINISHED = 5;
const TAIL_LINES = 8;
const LINE_LENGTH = 200;
const EVENT_LENGTH = 300;
const READ_CHUNK_BYTES = 8 * 1024 * 1024;
/** How long after a command ends its log may still be written to, such as by a final `echo`. */
const LOG_REUSE_GRACE_MS = 60_000;
/** Claude Code stops background commands after two hours at most. */
const STALE_TASK_MS = 2 * 60 * 60_000;
const BACKGROUND_TOOLS: Record<string, BackgroundTask["kind"]> = { Bash: "shell", Monitor: "monitor" };
/** How Claude Code words the result of a call that left a command running, with its task id. */
const BACKGROUND_RESULT =
  /^(?:Command running in background with ID: |Command did not complete\b[^\n]*?moved to the background \(ID: |Monitor started \(task )(\w+)/;

interface TaskRecord {
  id: string;
  kind: BackgroundTask["kind"];
  command: string | null;
  description: string | null;
  startedAt: string | null;
  outputPath: string | null;
  /** Files the command writes its output to, resolved against its working directory. */
  logFiles: string[];
  ended: { status: BackgroundTask["status"]; at: string | null; exitCode: number | null; summary: string | null } | null;
  latestEvent: string | null;
}

interface PendingCall {
  kind: BackgroundTask["kind"];
  command: string | null;
  description: string | null;
}

/** What has been read of one transcript; only bytes appended since the last refresh are parsed. */
interface ScanState {
  offset: number;
  carry: Buffer;
  pending: Map<string, PendingCall>;
  tasks: Map<string, TaskRecord>;
}

const transcriptPathCache = new Map<string, string>();
const scanCache = new Map<string, ScanState>();
const followCache = new Map<string, FollowState>();
const followsInFlight = new Map<string, Promise<FollowResult | null>>();

/** What has been read of a command's output or log; like transcripts, only new bytes are read. */
interface FollowState {
  size: number;
  mtimeMs: number;
  carry: Buffer;
  tail: string[];
  build: BuildLogReader;
}

/**
 * Every background command of a Claude session and of its subagents: all running ones, then the most
 * recently finished. `agentStopped` marks commands with no end notice as stopped, since they die with
 * the session.
 */
export async function readBackgroundTasks(
  sessionId: string,
  subagents: SubagentSource[],
  agentStopped: boolean,
): Promise<BackgroundTask[]> {
  const transcript = await findSessionTranscript(sessionId);
  if (!transcript) {
    return [];
  }
  const subagentDir = join(transcript.slice(0, -".jsonl".length), "subagents");
  const sources = [
    { path: transcript, startedBy: null },
    ...subagents.map((subagent) => ({
      path: join(subagentDir, `agent-${subagent.agentId}.jsonl`),
      startedBy: subagent.label,
    })),
  ];
  const scanned = await Promise.all(
    sources.map(async (source) => {
      const state = await scanTranscript(source.path).catch(() => null);
      return state ? [...state.tasks.values()].map((record) => ({ record, startedBy: source.startedBy })) : [];
    }),
  );
  const tasks = await Promise.all(
    scanned.flat().map(({ record, startedBy }) => toBackgroundTask(record, startedBy, agentStopped)),
  );
  const running = tasks
    .filter((task) => task.status === "running")
    .sort((a, b) => (a.startedAt ?? "").localeCompare(b.startedAt ?? ""));
  const finished = tasks
    .filter((task) => task.status !== "running")
    .sort((a, b) => (b.endedAt ?? b.startedAt ?? "").localeCompare(a.endedAt ?? a.startedAt ?? ""))
    .slice(0, MAX_FINISHED);
  return [...running, ...finished];
}

/** `<config>/projects/<encoded cwd>/<sessionId>.jsonl`; the encoded folder is found by search. */
async function findSessionTranscript(sessionId: string): Promise<string | null> {
  if (!/^[\w-]+$/.test(sessionId)) {
    return null;
  }
  const cached = transcriptPathCache.get(sessionId);
  if (cached) {
    return cached;
  }
  const projectsDir = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "projects");
  let projects: string[];
  try {
    projects = await readdir(projectsDir);
  } catch {
    return null;
  }
  for (const project of projects) {
    const path = join(projectsDir, project, `${sessionId}.jsonl`);
    const info = await stat(path).catch(() => null);
    if (info?.isFile()) {
      transcriptPathCache.set(sessionId, path);
      return path;
    }
  }
  return null;
}

async function scanTranscript(path: string): Promise<ScanState> {
  const info = await stat(path);
  let state = scanCache.get(path);
  if (!state || info.size < state.offset) {
    state = { offset: 0, carry: Buffer.alloc(0), pending: new Map(), tasks: new Map() };
    scanCache.set(path, state);
  }
  if (info.size === state.offset) {
    return state;
  }
  const file = await open(path, "r");
  try {
    while (state.offset < info.size) {
      const length = Math.min(READ_CHUNK_BYTES, info.size - state.offset);
      const chunk = Buffer.alloc(length);
      const { bytesRead } = await file.read(chunk, 0, length, state.offset);
      if (bytesRead === 0) {
        break;
      }
      state.offset += bytesRead;
      // The last line may still be being written, so it waits for the next read.
      const buffer = Buffer.concat([state.carry, chunk.subarray(0, bytesRead)]);
      const end = buffer.lastIndexOf(0x0a);
      state.carry = end === -1 ? buffer : buffer.subarray(end + 1);
      if (end !== -1) {
        for (const line of buffer.subarray(0, end).toString("utf8").split("\n")) {
          const entry = parseLine(line);
          if (entry) {
            readEntry(state, entry);
          }
        }
      }
    }
  } finally {
    await file.close();
  }
  return state;
}

function readEntry(state: ScanState, entry: Record<string, unknown>): void {
  const at = typeof entry.timestamp === "string" ? entry.timestamp : null;
  const message = isRecord(entry.message) ? entry.message : null;
  const blocks = Array.isArray(message?.content) ? message.content.filter(isRecord) : [];

  if (entry.type === "assistant") {
    for (const block of blocks) {
      const kind = typeof block.name === "string" ? BACKGROUND_TOOLS[block.name] : undefined;
      if (block.type === "tool_use" && kind && typeof block.id === "string") {
        const input = isRecord(block.input) ? block.input : {};
        state.pending.set(block.id, {
          kind,
          command: typeof input.command === "string" ? input.command : null,
          description: typeof input.description === "string" ? input.description : null,
        });
      }
    }
  } else if (entry.type === "user") {
    const result = isRecord(entry.toolUseResult) ? entry.toolUseResult : {};
    for (const block of blocks) {
      if (block.type !== "tool_result" || typeof block.tool_use_id !== "string") {
        continue;
      }
      const call = state.pending.get(block.tool_use_id);
      state.pending.delete(block.tool_use_id);
      if (!call) {
        continue;
      }
      // A shell command has a task id when started in the background or moved there after timing
      // out; a Monitor always runs in the background. Other calls ran in the foreground. Subagent
      // transcripts have no toolUseResult, so there the id is read from the start of the result text;
      // anywhere else that text could be a foreground command's output quoting it.
      const text = resultText(block.content);
      const taskId = isRecord(entry.toolUseResult)
        ? (call.kind === "monitor" ? result.taskId : result.backgroundTaskId)
        : BACKGROUND_RESULT.exec(text)?.[1];
      if (typeof taskId === "string") {
        state.tasks.set(taskId, {
          id: taskId,
          ...call,
          startedAt: at,
          outputPath: /Output is being written to: (\S+?\.output)/.exec(text)?.[1] ?? null,
          logFiles: call.command ? logTargets(call.command, typeof entry.cwd === "string" ? entry.cwd : null) : [],
          ended: null,
          latestEvent: null,
        });
      }
    }
    if (typeof message?.content === "string") {
      readNotifications(state, message.content, at);
    }
  } else if (entry.type === "attachment" && isRecord(entry.attachment)) {
    if (entry.attachment.commandMode === "task-notification" && typeof entry.attachment.prompt === "string") {
      readNotifications(state, entry.attachment.prompt, at);
    }
  } else if (entry.type === "queue-operation" && entry.operation === "enqueue" && typeof entry.content === "string") {
    readNotifications(state, entry.content, at);
  }
}

/**
 * A notice with a <status> ends the command. A Monitor's notice with only an <event> is one of its
 * events, except the one saying it expired, which is the last it sends.
 */
function readNotifications(state: ScanState, text: string, at: string | null): void {
  for (const [, body] of text.matchAll(/<task-notification>([\s\S]*?)<\/task-notification>/g)) {
    const task = state.tasks.get(tag(body, "task-id") ?? "");
    if (!task) {
      continue;
    }
    task.outputPath ??= tag(body, "output-file");
    const event = tag(body, "event");
    if (event) {
      task.latestEvent = truncate(event.trim(), EVENT_LENGTH);
    }
    const status = tag(body, "status");
    const summary = tag(body, "summary");
    if (status) {
      const exitCode = summary ? Number(/exit code (\d+)/.exec(summary)?.[1] ?? NaN) : NaN;
      task.ended = {
        status: endStatus(status, exitCode),
        at,
        exitCode: Number.isNaN(exitCode) ? null : exitCode,
        summary,
      };
    } else if (event?.startsWith("[Monitor expired") && !task.ended) {
      task.ended = { status: "completed", at, exitCode: null, summary: event };
    }
  }
}

function endStatus(status: string, exitCode: number): BackgroundTask["status"] {
  if (status === "failed" || (status === "completed" && exitCode > 0)) {
    return "failed";
  }
  return status === "completed" ? "completed" : "canceled";
}

async function toBackgroundTask(record: TaskRecord, startedBy: string | null, agentStopped: boolean): Promise<BackgroundTask> {
  const logFile = await currentLog(record);
  const followed = logFile ?? record.outputPath;
  const output = followed ? await follow(followed).catch(() => null) : null;
  const lastOutputAt = output ? new Date(output.mtimeMs).toISOString() : null;
  let status = record.ended?.status ?? "running";
  if (status === "running") {
    const lastSign = Math.max(Date.parse(lastOutputAt ?? "") || 0, Date.parse(record.startedAt ?? "") || 0);
    if (agentStopped || Date.now() - lastSign > STALE_TASK_MS) {
      status = "canceled";
    }
  }
  return {
    id: record.id,
    kind: record.kind,
    description: record.description,
    command: record.command ? truncate(record.command.trim(), LINE_LENGTH) : null,
    startedBy,
    status,
    startedAt: record.startedAt,
    endedAt: record.ended?.at ?? null,
    lastOutputAt,
    exitCode: record.ended?.exitCode ?? null,
    summary: record.ended?.summary ?? null,
    latestEvent: record.latestEvent,
    logFile,
    outputTail: output?.lines ?? [],
    build: output?.build ?? null,
  };
}

/**
 * The last lines of a file and the build progress in it, reading only what was appended since last
 * time. Commands writing to the same log share one read.
 */
function follow(path: string): Promise<FollowResult | null> {
  const running = followsInFlight.get(path);
  if (running) {
    return running;
  }
  const reading = readFollowed(path).finally(() => followsInFlight.delete(path));
  followsInFlight.set(path, reading);
  return reading;
}

interface FollowResult {
  mtimeMs: number;
  lines: string[];
  build: BackgroundTask["build"];
}

async function readFollowed(path: string): Promise<FollowResult | null> {
  const info = await stat(path);
  if (!info.isFile()) {
    return null;
  }
  let state = followCache.get(path);
  if (!state || info.size < state.size) {
    state = { size: 0, mtimeMs: 0, carry: Buffer.alloc(0), tail: [], build: new BuildLogReader() };
    followCache.set(path, state);
  }
  if (info.size > state.size) {
    const file = await open(path, "r");
    try {
      while (state.size < info.size) {
        const length = Math.min(READ_CHUNK_BYTES, info.size - state.size);
        const chunk = Buffer.alloc(length);
        const { bytesRead } = await file.read(chunk, 0, length, state.size);
        if (bytesRead === 0) {
          break;
        }
        state.size += bytesRead;
        const buffer = Buffer.concat([state.carry, chunk.subarray(0, bytesRead)]);
        const end = buffer.lastIndexOf(0x0a);
        state.carry = end === -1 ? buffer : buffer.subarray(end + 1);
        if (end !== -1) {
          for (const line of buffer.subarray(0, end).toString("utf8").split("\n")) {
            readOutputLine(state, line);
          }
        }
      }
    } finally {
      await file.close();
    }
  }
  state.mtimeMs = info.mtimeMs;
  // A line still being written, such as a progress bar, is shown but not yet counted.
  const partial = cleanLine(state.carry.toString("utf8"));
  return {
    mtimeMs: state.mtimeMs,
    lines: partial ? [...state.tail.slice(1 - TAIL_LINES), partial] : state.tail,
    build: state.build.progress(),
  };
}

function readOutputLine(state: FollowState, raw: string): void {
  const visible = stripTerminal(raw);
  state.build.read(visible);
  // Claude Code appends the exit line itself; the end notice already gives the exit code.
  if (visible.length === 0 || /^\[exited with code \d+\]$/.test(visible)) {
    return;
  }
  state.tail.push(truncate(visible, LINE_LENGTH));
  if (state.tail.length > TAIL_LINES) {
    state.tail.shift();
  }
}

/**
 * The most recently written of the command's log files, since it can write to several in turn. A log
 * written after the command ended belongs to a later command reusing it, so it is left out.
 */
async function currentLog(record: TaskRecord): Promise<string | null> {
  const endedAt = record.ended?.at ? Date.parse(record.ended.at) : NaN;
  let newest: { path: string; mtimeMs: number } | null = null;
  for (const path of record.logFiles) {
    const info = await stat(path).catch(() => null);
    const reused = info !== null && info.mtimeMs > endedAt + LOG_REUSE_GRACE_MS;
    if (info?.isFile() && !reused && (!newest || info.mtimeMs > newest.mtimeMs)) {
      newest = { path, mtimeMs: info.mtimeMs };
    }
  }
  return newest?.path ?? null;
}

const SHELL_WORD = String.raw`("[^"$]+"|'[^']+'|[^\s;&|<>()$'"]+)`;
const REDIRECT = new RegExp(String.raw`(?:^|[^<>&\d])(?:\d|&)?>>?\s*${SHELL_WORD}`, "g");
const TEE = new RegExp(String.raw`\btee\s+(?:-\w+\s+)*${SHELL_WORD}`, "g");
const CD = new RegExp(String.raw`(?:^|[;&|\n]\s*)cd\s+${SHELL_WORD}`, "g");

/**
 * Files a command sends output to with `>`, `>>`, `&>` or `tee`. A relative path is resolved against
 * the last `cd` before it, or the directory the command ran in. Paths with variables are skipped.
 */
function logTargets(command: string, cwd: string | null): string[] {
  const cds = [...command.matchAll(CD)].map((match) => ({ index: match.index ?? 0, dir: unquote(match[1] ?? "") }));
  const targets = new Set<string>();
  for (const match of [...command.matchAll(REDIRECT), ...command.matchAll(TEE)]) {
    const target = unquote(match[1] ?? "");
    if (!target || target.startsWith("/dev/")) {
      continue;
    }
    const cd = cds.filter((entry) => entry.index < (match.index ?? 0)).at(-1)?.dir;
    const dir = cd ? expandHome(cd) : cwd;
    const base = dir && !isAbsolute(dir) ? (cwd ? resolve(cwd, dir) : null) : dir;
    const path = expandHome(target);
    if (isAbsolute(path)) {
      targets.add(path);
    } else if (base) {
      targets.add(resolve(base, path));
    }
  }
  return [...targets];
}

function unquote(word: string): string {
  return /^(["']).*\1$/.test(word) ? word.slice(1, -1) : word;
}

function expandHome(path: string): string {
  return path === "~" || path.startsWith("~/") ? join(homedir(), path.slice(1)) : path;
}

function cleanLine(line: string): string {
  return truncate(stripTerminal(line), LINE_LENGTH);
}

/** Keeps what a terminal would show: the text after the last carriage return, without colour codes. */
function stripTerminal(line: string): string {
  const visible = line.slice(line.lastIndexOf("\r") + 1);
  return visible.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").trimEnd();
}

function tag(body: string, name: string): string | null {
  return new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(body)?.[1] ?? null;
}

function resultText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .filter(isRecord)
      .map((block) => (typeof block.text === "string" ? block.text : ""))
      .join(" ");
  }
  return "";
}

function parseLine(line: string): Record<string, unknown> | null {
  if (!line.trim()) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(line);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
