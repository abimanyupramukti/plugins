// Reads the transcripts Claude Code writes for each subagent, so the Progress tab can show what a
// subagent is doing. Paseo's plugin API only reports a subagent's status. Everything here fails
// soft: a missing or unreadable transcript just means no detail for that subagent.
import { readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ProgressTask, SubagentStep } from "../shared/progress";

/** A tool call that has not had its result yet, so it is what the subagent is doing now. */
export interface OpenCall {
  id: string;
  tool: string;
  summary: string | null;
  at: string | null;
  command: string | null;
  /** How long a foreground command may run before Claude Code moves it to the background. */
  timeoutMs: number | null;
}

export interface SubagentTranscript {
  agentId: string;
  toolUseId: string | null;
  type: string | null;
  description: string | null;
  nested: boolean;
  /** The subagent handed its report back, or its last assistant message is a final answer. */
  finished: boolean;
  model: string | null;
  narration: string | null;
  steps: number;
  startedAt: string | null;
  /** The newest reply or tool result; notices queued for it and request records don't count. */
  lastActivityAt: string | null;
  /** When it handed back or gave its final answer, while it stays finished. */
  endedAt: string | null;
  /** The newest call still waiting for its result, or null while the model writes its next step. */
  open: OpenCall | null;
  recentSteps: SubagentStep[];
  tasks: ProgressTask[];
  result: string | null;
}

const RECENT_STEPS = 8;
const SUMMARY_LENGTH = 120;
const RESULT_LENGTH = 300;
const NARRATION_LENGTH = 200;
/** The tool a background subagent calls to deliver its final report to its caller. */
const HANDBACK_TOOL = "SubagentHandback";
const SUMMARY_KEYS = ["description", "command", "file_path", "path", "pattern", "url", "query", "prompt", "subject"];

const dirCache = new Map<string, string | null>();
const transcriptCache = new Map<string, { size: number; mtimeMs: number; transcript: SubagentTranscript }>();

/** Every subagent transcript of a Claude session, oldest first. */
export async function readSessionSubagents(sessionId: string): Promise<SubagentTranscript[]> {
  const dir = await findSubagentDir(sessionId);
  if (!dir) {
    return [];
  }
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    dirCache.delete(sessionId);
    return [];
  }
  const ids = names.filter((name) => name.endsWith(".jsonl")).map((name) => name.slice(0, -".jsonl".length));
  const transcripts = await Promise.all(ids.map((id) => readSubagent(dir, id).catch(() => null)));
  return transcripts
    .filter((transcript): transcript is SubagentTranscript => transcript !== null)
    .sort((a, b) => (a.startedAt ?? "").localeCompare(b.startedAt ?? ""));
}

/** `<config>/projects/<encoded cwd>/<sessionId>/subagents`; the encoded folder is found by search. */
async function findSubagentDir(sessionId: string): Promise<string | null> {
  if (!/^[\w-]+$/.test(sessionId)) {
    return null;
  }
  const cached = dirCache.get(sessionId);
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
    const dir = join(projectsDir, project, sessionId, "subagents");
    const info = await stat(dir).catch(() => null);
    if (info?.isDirectory()) {
      dirCache.set(sessionId, dir);
      return dir;
    }
  }
  // Not cached: the folder appears once the session starts its first subagent.
  return null;
}

/** Re-parses only when the transcript changed since the last refresh. */
async function readSubagent(dir: string, id: string): Promise<SubagentTranscript> {
  const path = join(dir, `${id}.jsonl`);
  const info = await stat(path);
  const cached = transcriptCache.get(path);
  if (cached && cached.size === info.size && cached.mtimeMs === info.mtimeMs) {
    return cached.transcript;
  }
  const [content, meta] = await Promise.all([readFile(path, "utf8"), readMeta(join(dir, `${id}.meta.json`))]);
  const transcript = parseTranscript(id.replace(/^agent-/, ""), content, meta);
  transcriptCache.set(path, { size: info.size, mtimeMs: info.mtimeMs, transcript });
  return transcript;
}

async function readMeta(path: string): Promise<Record<string, unknown>> {
  try {
    const parsed: unknown = JSON.parse(await readFile(path, "utf8"));
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseTranscript(agentId: string, content: string, meta: Record<string, unknown>): SubagentTranscript {
  const steps: SubagentStep[] = [];
  const open = new Map<string, OpenCall>();
  const tasks = new TaskListBuilder();
  let startedAt: string | null = null;
  let lastActivityAt: string | null = null;
  let result: string | null = null;
  let finished = false;
  let handbackId: string | null = null;
  let model: string | null = null;
  let narration: string | null = null;
  let endedAt: string | null = null;

  for (const line of content.split("\n")) {
    const entry = parseLine(line);
    if (!entry) {
      continue;
    }
    const at = typeof entry.timestamp === "string" ? entry.timestamp : null;
    if (at) {
      startedAt ??= at;
      if (entry.type === "assistant" || entry.type === "user") {
        lastActivityAt = at;
      }
    }
    const message = isRecord(entry.message) ? entry.message : null;
    const blocks = Array.isArray(message?.content) ? message.content.filter(isRecord) : [];
    if (entry.type === "assistant" && typeof message?.model === "string" && !message.model.startsWith("<")) {
      model = message.model;
    }
    // A handback ends the subagent even though it is a tool call; its own result does not undo that.
    const wasFinished = finished;
    if (entry.type === "assistant" && blocks.length > 0) {
      handbackId = null;
      finished = !blocks.some((block) => block.type === "tool_use") && blocks.some((block) => block.type === "text");
    } else if (
      entry.type === "user" &&
      blocks.some((block) => block.type === "tool_result" && block.tool_use_id !== handbackId)
    ) {
      finished = false;
    }
    for (const block of blocks) {
      if (block.type === "tool_use" && typeof block.name === "string") {
        const input = isRecord(block.input) ? block.input : {};
        const summary = summarizeInput(input);
        const id = String(block.id ?? "");
        steps.push({ tool: block.name, summary, at });
        open.set(id, { id, tool: block.name, summary, at, command: stringField(input.command), timeoutMs: timeoutField(input.timeout) });
        tasks.onToolUse(id, block.name, input);
        if (block.name === HANDBACK_TOOL) {
          handbackId = id;
          finished = true;
          endedAt = at;
          result = stringField(input.message)?.trim() || result;
        }
      } else if (block.type === "tool_result") {
        open.delete(String(block.tool_use_id ?? ""));
        tasks.onToolResult(String(block.tool_use_id ?? ""), resultText(block.content));
      } else if (block.type === "text" && entry.type === "assistant" && typeof block.text === "string") {
        result = block.text.trim() || result;
        narration = narrationOf(block.text) ?? narration;
      }
    }
    // The first entry that finishes it is when it ended; resuming it clears that.
    if (!finished) {
      endedAt = null;
    } else if (!wasFinished) {
      endedAt ??= at;
    }
  }

  return {
    agentId,
    toolUseId: typeof meta.toolUseId === "string" ? meta.toolUseId : null,
    type: typeof meta.agentType === "string" ? meta.agentType : null,
    description: typeof meta.description === "string" ? meta.description : null,
    nested: typeof meta.spawnDepth === "number" && meta.spawnDepth > 1,
    finished,
    model,
    narration,
    steps: steps.length,
    startedAt,
    lastActivityAt,
    endedAt: finished ? endedAt : null,
    open: finished ? null : ([...open.values()].at(-1) ?? null),
    recentSteps: steps.slice(-RECENT_STEPS),
    tasks: tasks.list(),
    result: finished && result ? truncate(result, RESULT_LENGTH) : null,
  };
}

/**
 * Rebuilds a subagent's own task list. TodoWrite replaces the whole list; TaskCreate adds one
 * task whose number arrives in its result ("Task #2 created"); TaskUpdate changes one by number.
 */
class TaskListBuilder {
  private todo: ProgressTask[] | null = null;
  private readonly tasks = new Map<string, ProgressTask>();
  private readonly pendingCreates = new Map<string, ProgressTask>();

  onToolUse(id: string, name: string, input: Record<string, unknown>): void {
    if (name === "TodoWrite" && Array.isArray(input.todos)) {
      this.todo = input.todos.filter(isRecord).map((todo) => ({
        text: String(todo.content ?? ""),
        activeText: typeof todo.activeForm === "string" ? todo.activeForm : null,
        status: taskStatus(todo.status),
      }));
    } else if (name === "TaskCreate") {
      const text = String(input.subject ?? input.description ?? "");
      const activeText = typeof input.activeForm === "string" ? input.activeForm : null;
      this.pendingCreates.set(id, { text, activeText, status: "pending" });
    } else if (name === "TaskUpdate" && input.taskId !== undefined) {
      const task = this.tasks.get(String(input.taskId));
      if (task && input.status !== undefined) {
        task.status = taskStatus(input.status);
      }
    }
  }

  onToolResult(toolUseId: string, text: string): void {
    const created = this.pendingCreates.get(toolUseId);
    if (!created) {
      return;
    }
    this.pendingCreates.delete(toolUseId);
    const number = /#(\w+)/.exec(text)?.[1] ?? String(this.tasks.size + 1);
    this.tasks.set(number, created);
  }

  list(): ProgressTask[] {
    return this.todo ?? [...this.tasks.values()];
  }
}

function taskStatus(value: unknown): ProgressTask["status"] {
  return value === "completed" || value === "in_progress" ? value : "pending";
}

/** The input field that best says what a tool call does, such as its command or file. */
export function summarizeInput(input: Record<string, unknown>): string | null {
  for (const key of SUMMARY_KEYS) {
    const value = input[key];
    if (typeof value === "string" && value.trim()) {
      return truncate(value.trim().replace(/\s+/g, " "), SUMMARY_LENGTH);
    }
  }
  return null;
}

/**
 * The first sentence or two of a message, as plain text: what an agent says it is doing is nearly
 * always how its message opens, and the rest is detail.
 */
export function narrationOf(text: string): string | null {
  const paragraph = text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .find((part) => part.length > 0 && !part.startsWith("```"));
  if (!paragraph) {
    return null;
  }
  // A list under the opening line is detail, so the opening stops where the list starts.
  const lines = paragraph.split("\n");
  const listStart = lines.findIndex((line, index) => index > 0 && /^\s*(?:[-*•]|\d+[.)])\s/.test(line));
  const plain = (listStart === -1 ? lines : lines.slice(0, listStart))
    .map((line) => line.replace(/^\s*(?:#+|>)\s*/, ""))
    .join(" ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  // A short first sentence, such as "Done.", says little on its own, so the next one joins it.
  let end = sentenceEnd(plain, 0);
  if (end !== -1 && end < 60) {
    end = sentenceEnd(plain, end + 1);
  }
  const opening = (end === -1 ? plain : plain.slice(0, end + 1)).trim();
  return opening ? truncate(opening, NARRATION_LENGTH) : null;
}

/**
 * The index of the stop that ends the sentence starting at `from`, or -1 when it runs to the end. A
 * stop must be followed by a space, so `iOS 27.0` or `File.swift` doesn't end a sentence.
 */
function sentenceEnd(text: string, from: number): number {
  const match = /[.!?:](?=\s|$)/.exec(text.slice(from));
  return match ? from + match.index : -1;
}

function stringField(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function timeoutField(value: unknown): number | null {
  return typeof value === "number" && value > 0 ? value : null;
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
    // The line being written right now can be incomplete.
    return null;
  }
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
