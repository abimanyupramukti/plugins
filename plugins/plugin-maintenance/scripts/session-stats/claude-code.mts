import { createReadStream } from "node:fs";
import { readdir, realpath, stat } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import type { EventBody, LimitKind, ToolCall, Transcript, TranscriptEvent, TranscriptReader } from "./events.mts";

type Block = { type?: string; text?: string; id?: string; tool_use_id?: string; name?: string; input?: Record<string, unknown> };

type Entry = {
  type?: string;
  uuid?: string;
  timestamp?: string;
  entrypoint?: string;
  version?: string;
  effort?: string;
  error?: string;
  isMeta?: boolean;
  sessions?: { via?: string }[];
  attachment?: { type?: string; commandMode?: string; prompt?: string | Block[] };
  promptSource?: unknown;
  turnOrigin?: unknown;
  isCompactSummary?: boolean;
  isApiErrorMessage?: boolean;
  forkedFrom?: { messageUuid?: string };
  quotaLimits?: { status?: string; rateLimitType?: string };
  message?: {
    id?: string;
    model?: string;
    stop_reason?: string | null;
    content?: string | Block[];
    usage?: { output_tokens?: number };
  };
};

const INTERACTIVE_ENTRYPOINTS = new Set(["cli", "t3-code"]);
const USER_PROMPT_SOURCES = new Set<unknown>(["sdk", "typed"]);
const USER_TURN_ORIGINS = new Set<unknown>(["sdk", "human"]);
const STARTED_BY_SESSION = "derived-from";
const AGENT_PROMPT =
  /^\s*(?:Delegated task node:|\[T3 Code: the agent in T3 thread|Update on pull request #|Continue where you left off\. Your last turn)/;
const DELEGATE_REPORT = /^\s*Delegated task node:/;
const FINISHED_TOOL = /^\s*<task-notification>[\s\S]*?<tool-use-id>([^<]+)<\/tool-use-id>/;
const INTERRUPTION = /^\s*\[Request interrupted by user/;
const SYNTHETIC_MODEL = "<synthetic>";
const SUBAGENT_DIRECTORY = "subagents";
const TRANSCRIPT_SUFFIX = ".jsonl";
const LIMIT_MESSAGE = /you[’']ve hit your\b[^.·\n]*\blimit|usage limit reached/i;
const COMMAND_PREFIX = /^\s*<command-(name|message)>/;
const COMMAND_NAME = /<command-name>\/?([^<\s]+)<\/command-name>/;

export const claudeCodeReader: TranscriptReader = {
  async *transcripts(root, modifiedSince) {
    const visited = new Set<string>();
    const found: (Transcript & { modifiedAt: number })[] = [];
    await collectTranscripts(await realpath(root), modifiedSince, visited, found);
    found.sort((left, right) => left.modifiedAt - right.modifiedAt || left.path.localeCompare(right.path));
    yield* found.map(({ path, sessionId, isSubagent }) => ({ path, sessionId, isSubagent }));
  },

  async *events(transcript) {
    for await (const line of readLines(transcript.path)) {
      if (line.trim() === "") continue;
      const entry = parseEntry(line);
      if (entry === null) yield { kind: "malformed" };
      else if (isStartedByAnotherSession(entry)) yield { kind: "startedBySession" };
      else yield* normalize(entry);
    }
  },
};

async function collectTranscripts(
  path: string,
  modifiedSince: number,
  visited: Set<string>,
  found: (Transcript & { modifiedAt: number })[],
): Promise<void> {
  try {
    const resolved = await realpath(path);
    if (visited.has(resolved)) return;
    visited.add(resolved);
    const stats = await stat(resolved);
    if (stats.isDirectory()) {
      for (const name of await readdir(resolved)) {
        await collectTranscripts(join(resolved, name), modifiedSince, visited, found);
      }
    } else if (resolved.endsWith(TRANSCRIPT_SUFFIX) && stats.mtimeMs >= modifiedSince) {
      found.push({ path: resolved, modifiedAt: stats.mtimeMs, ...identify(resolved) });
    }
  } catch (error) {
    process.stderr.write(`warning: skipped ${path}: ${(error as Error).message}\n`);
  }
}

function identify(path: string): Pick<Transcript, "sessionId" | "isSubagent"> {
  const parts = path.split(sep);
  const subagentIndex = parts.lastIndexOf(SUBAGENT_DIRECTORY);
  if (subagentIndex > 0) return { sessionId: parts[subagentIndex - 1], isSubagent: true };
  return { sessionId: basename(path, TRANSCRIPT_SUFFIX), isSubagent: false };
}

async function* readLines(path: string): AsyncIterable<string> {
  let pending: string[] = [];
  for await (const chunk of createReadStream(path, { encoding: "utf8" })) {
    const pieces = (chunk as string).split("\n");
    pending.push(pieces[0]);
    if (pieces.length === 1) continue;
    yield pending.join("");
    yield* pieces.slice(1, -1);
    pending = [pieces[pieces.length - 1]];
  }
  yield pending.join("");
}

function parseEntry(line: string): Entry | null {
  try {
    const value: unknown = JSON.parse(line);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Entry) : null;
  } catch {
    return null;
  }
}

function isStartedByAnotherSession({ type, sessions }: Entry): boolean {
  return type === STARTED_BY_SESSION && (sessions ?? []).some(({ via }) => via === "subprocess");
}

function* normalize(entry: Entry): Iterable<TranscriptEvent> {
  const at = Date.parse(entry.timestamp ?? "");
  if (Number.isNaN(at)) return;
  for (const body of queuedEvents(entry)) yield { ...body, at };
  if (entry.type !== "user" && entry.type !== "assistant") return;
  const bodies = entry.type === "user" ? userEvents(entry) : assistantEvents(entry);
  yield {
    kind: "activity",
    at,
    interactive: INTERACTIVE_ENTRYPOINTS.has(entry.entrypoint ?? ""),
    harnessVersion: entry.version ?? null,
  };
  for (const body of bodies) yield { ...body, at };
}

function queuedEvents({ type, attachment }: Entry): EventBody[] {
  if (type !== "attachment" || attachment?.type !== "queued_command") return [];
  const text = textOf(attachment.prompt);
  if (attachment.commandMode === "prompt" && !AGENT_PROMPT.test(text)) return [{ kind: "followUp", text }];
  return agentNotices(text);
}

function agentNotices(text: string): EventBody[] {
  const finishedTool = FINISHED_TOOL.exec(text)?.[1];
  if (finishedTool !== undefined) return [{ kind: "backgroundDone", id: finishedTool.trim() }];
  return DELEGATE_REPORT.test(text) ? [{ kind: "delegateReport" }] : [];
}

function userEvents(entry: Entry): EventBody[] {
  const content = entry.message?.content;
  const results = Array.isArray(content) ? content.filter((block) => block.type === "tool_result") : [];
  if (results.length > 0) return results.map((block) => ({ kind: "toolResult", id: block.tool_use_id ?? "" }));
  if (entry.isCompactSummary) return [];
  const text = textOf(content);
  if (INTERRUPTION.test(text)) return [{ kind: "interruption" }];
  const events: EventBody[] = entry.isMeta ? [] : [{ kind: "prompt" }, ...agentNotices(text)];
  const command = COMMAND_PREFIX.test(text) ? COMMAND_NAME.exec(text)?.[1] : undefined;
  if (command !== undefined) {
    events.push({ kind: "skillCommand", id: entry.forkedFrom?.messageUuid ?? entry.uuid ?? "", name: command });
  }
  if (isUserRequest(entry, text, command !== undefined)) events.push({ kind: "request", text });
  return events;
}

function isUserRequest(entry: Entry, text: string, isCommand: boolean): boolean {
  if (entry.isMeta || AGENT_PROMPT.test(text)) return false;
  return USER_PROMPT_SOURCES.has(entry.promptSource) || (isCommand && USER_TURN_ORIGINS.has(entry.turnOrigin));
}

function assistantEvents(entry: Entry): EventBody[] {
  const message = entry.message;
  if (message === undefined) return [];
  const messageId = message.id ?? entry.uuid ?? "";
  const limit = limitOf(entry);
  if (limit !== null) return [{ kind: "limitHit", id: entry.forkedFrom?.messageUuid ?? entry.uuid ?? messageId, limit }];
  if (message.model === SYNTHETIC_MODEL || entry.isApiErrorMessage) return [];
  const content = Array.isArray(message.content) ? message.content : [];
  const events: EventBody[] = [
    {
      kind: "reply",
      messageId,
      model: message.model ?? "unknown",
      outputTokens: message.usage?.output_tokens ?? 0,
      effort: entry.effort ?? null,
      text: textOf(content),
      endsTurn: message.stop_reason === "end_turn",
    },
  ];
  for (const block of content) {
    if (block.type === "tool_use") events.push({ kind: "toolCall", id: block.id ?? "", call: toolCall(block) });
  }
  return events;
}

function textOf(content: string | Block[] | undefined): string {
  if (typeof content === "string") return content;
  return (content ?? [])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("\n");
}

function limitOf(entry: Entry): LimitKind | null {
  const isApiError = entry.isApiErrorMessage || entry.message?.model === SYNTHETIC_MODEL;
  if (!isApiError) return null;
  const text = textOf(entry.message?.content);
  if (entry.quotaLimits?.status !== "rejected" && !LIMIT_MESSAGE.test(text)) return null;
  const description = `${entry.quotaLimits?.rateLimitType ?? ""} ${text}`;
  if (/five_hour|5-hour/i.test(description)) return "fiveHour";
  if (/seven_day|weekly/i.test(description)) return "weekly";
  if (/session/i.test(description)) return "session";
  return "other";
}

function toolCall(block: Block): ToolCall {
  const input = block.input ?? {};
  const textInput = (key: string) => (typeof input[key] === "string" ? (input[key] as string) : null);
  switch (block.name) {
    case "Skill":
      return { tool: "skill", name: textInput("skill") ?? "unknown" };
    case "Bash":
      return { tool: "shell", command: textInput("command") ?? "", background: input.run_in_background === true };
    case "Workflow":
      return { tool: "workflow", script: textInput("script") };
    case "AskUserQuestion":
      return { tool: "askUser" };
    case "ExitPlanMode":
      return { tool: "askPlanApproval" };
    case "TaskCreate":
      return { tool: "taskCreate" };
    case "Monitor":
      return { tool: "monitor" };
    default:
      return { tool: "other" };
  }
}
