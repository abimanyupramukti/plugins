import type { PluginHandlerContext, PluginLifecycleEvents } from "@getpaseo/plugin/server";
import {
  type AgentNudge,
  type AgentProgress,
  type BackgroundTask,
  type CurrentActivity,
  type ProgressTask,
  STALL_AFTER_MS,
  type SubagentProgress,
} from "../shared/progress";
import { readSessionActivity, type SessionActivity } from "./background-tasks";
import { listSavedPlans } from "./core/plans.mts";
import { narrationOf, type OpenCall, readSessionSubagents, type SubagentTranscript } from "./subagent-transcripts";

// Derived from the host-provided plugin SDK; a Git install has no node_modules for @getpaseo/protocol.
type PaseoApi = PluginHandlerContext["paseo"];
type PaseoAgent = Awaited<ReturnType<PaseoApi["agents"]["list"]>>["entries"][number]["agent"];
type AgentTimelineItem = PluginLifecycleEvents["agent.turn_ended"]["timeline"][number];
type AgentTaskItem = Extract<AgentTimelineItem, { type: "todo" }>["items"][number];
type ToolCallItem = Extract<AgentTimelineItem, { type: "tool_call" }>;
type SubagentDetail = Extract<ToolCallItem["detail"], { type: "sub_agent" }>;

const AGENT_PAGE_SIZE = 200;
const MAX_AGENT_PAGES = 10;
const TIMELINE_PAGE_SIZE = 200;
const MAX_FINISHED_SUBAGENTS = 5;
const MAX_TIMELINE_PAGES = 5;
/** An unfinished subagent that has been quiet this long is given up on; Claude Code's own limit. */
const ABANDONED_SUBAGENT_MS = 2 * 60 * 60_000;
/** Tools that wait on a subagent, so their call stays open while the subagent works. */
const SUBAGENT_TOOLS = new Set(["Agent", "Task"]);
/** Claude Code moves a foreground command to the background at its timeout, two minutes unless set. */
const BASH_DEFAULT_TIMEOUT_MS = 2 * 60_000;
/** How many names a nudge line lists before it says how many more there are. */
const NUDGE_NAMES = 3;

/** The live output and usual duration of running foreground commands; see `SessionActivity`. */
type LiveCommands = Pick<SessionActivity, "foreground" | "typical">;
const NO_LIVE_COMMANDS: LiveCommands = { foreground: new Map(), typical: new Map() };

interface WorkspaceProgressInput {
  workspaceId: string;
  cwd: string;
}

type WorkspaceProgress = Awaited<ReturnType<typeof readProgress>>;
const readsInFlight = new Map<string, Promise<WorkspaceProgress>>();

/** Every open tab polls, so a read already under way for the workspace is shared, not repeated. */
export function readWorkspaceProgress(paseo: PaseoApi, input: WorkspaceProgressInput): Promise<WorkspaceProgress> {
  const key = `${input.workspaceId}\u0000${input.cwd}`;
  const running = readsInFlight.get(key);
  if (running) {
    return running;
  }
  const read = readProgress(paseo, input).finally(() => readsInFlight.delete(key));
  readsInFlight.set(key, read);
  return read;
}

async function readProgress(paseo: PaseoApi, { workspaceId, cwd }: WorkspaceProgressInput) {
  const agents = (await listActiveAgents(paseo)).filter((agent) => agent.workspaceId === workspaceId);
  const [progress, plans] = await Promise.all([
    Promise.all(agents.map((agent) => readAgentProgress(paseo, agent))),
    listSavedPlans(cwd),
  ]);
  return { agents: progress, plans };
}

/**
 * Wakes an agent up to check its progress. An idle agent gets a new turn; a running one gets the
 * message added to its current turn, or, with `interrupt`, has that turn stopped first. The message
 * is built from the nudge the panel showed, so sending doesn't wait on a progress read.
 */
export async function nudgeAgent(
  paseo: PaseoApi,
  { agentId, interrupt, nudge }: { agentId: string; interrupt: boolean; nudge: AgentNudge | null },
): Promise<{ sent: boolean; reason: string | null }> {
  const handle = paseo.agents.ref(agentId);
  await handle.refresh();
  const agent = handle.current();
  if (!agent || agent.status === "closed" || agent.archivedAt) {
    return { sent: false, reason: "The agent is closed." };
  }
  const running = agent.status === "running";
  await handle.send(nudgeMessage(nudge, interrupt && running), running ? { activeTurnBehavior: interrupt ? "interrupt" : "steer" } : {});
  return { sent: true, reason: null };
}

/** The agent directory has no workspace filter and is paged, so every page is read. */
async function listActiveAgents(paseo: PaseoApi): Promise<PaseoAgent[]> {
  const agents: PaseoAgent[] = [];
  let cursor: string | undefined;
  for (let pageCount = 0; pageCount < MAX_AGENT_PAGES; pageCount += 1) {
    const { entries, pageInfo } = await paseo.agents.list({
      page: { limit: AGENT_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
    });
    agents.push(...entries.map(({ agent }) => agent).filter((agent) => !agent.archivedAt));
    if (!pageInfo.nextCursor) {
      break;
    }
    cursor = pageInfo.nextCursor;
  }
  return agents;
}

async function readAgentProgress(paseo: PaseoApi, agent: PaseoAgent): Promise<AgentProgress> {
  const stopped = agent.status === "closed";
  const running = agent.status === "running";
  const waitingOnPermission = (agent.pendingPermissions?.length ?? 0) > 0;
  const { tasks, subagents, session, narration } = await readAgentActivity(paseo, agent.id, claudeSessionId(agent), stopped);
  const lastActivityAt = latest(agent.updatedAt, session?.lastActivityAt ?? null);
  const open = session?.open ?? null;
  const current = running ? currentActivity(open, session?.lastActivityAt ?? null, session ?? NO_LIVE_COMMANDS) : null;
  const busySubagent = subagents.some((subagent) => subagent.status === "running" && !subagent.stalled);
  const waitingOnSubagent = current?.step !== null && current?.step !== undefined && SUBAGENT_TOOLS.has(current.step.tool) && busySubagent;
  const quietSince = latest(lastActivityAt, current?.output?.lastOutputAt ?? null, current?.since ?? null, allowedUntil(open));
  const stalled = running && !waitingOnPermission && !waitingOnSubagent && quietFor(quietSince) >= STALL_AFTER_MS;
  const backgroundTasks = session?.backgroundTasks ?? [];
  const progress: AgentProgress = {
    id: agent.id,
    title: agent.title ?? null,
    provider: agent.provider,
    model: agent.model ?? agent.runtimeInfo?.model ?? null,
    narration,
    status: agent.status,
    attention: waitingOnPermission ? "permission" : (agent.attentionReason ?? null),
    lastActivityAt,
    current,
    stalled,
    nudge: null,
    tasks,
    subagents,
    backgroundTasks,
  };
  progress.nudge = stopped || waitingOnPermission ? null : nudgeFor(progress, session?.lastActivityAt ?? null);
  return progress;
}

/**
 * Claude agents expose the session whose transcripts hold the per-subagent and background detail.
 * `runtimeInfo.sessionId` stays null until the agent's first turn ends, so the persistence handle,
 * which is set as soon as the session starts, is read first.
 */
function claudeSessionId(agent: PaseoAgent): string | null {
  const isClaude = agent.provider === "claude" || agent.provider.startsWith("claude/");
  return isClaude ? (agent.persistence?.sessionId ?? agent.runtimeInfo?.sessionId ?? null) : null;
}

/**
 * The newest `todo` timeline item is the agent's current task list. Subagent status comes from the
 * most recent page; their steps, tasks and results, the agent's open call, and every background
 * command come from Claude's transcripts.
 */
async function readAgentActivity(
  paseo: PaseoApi,
  agentId: string,
  sessionId: string | null,
  stopped: boolean,
): Promise<{ tasks: ProgressTask[]; subagents: SubagentProgress[]; session: SessionActivity | null; narration: string | null }> {
  const timeline = paseo.agents.ref(agentId).timeline;
  let page = await timeline.refetch({ direction: "tail", limit: TIMELINE_PAGE_SIZE });
  const transcripts = sessionId ? await readSessionSubagents(sessionId).catch(() => []) : [];
  const session = sessionId
    ? await readSessionActivity(
        sessionId,
        transcripts.map((transcript) => ({
          agentId: transcript.agentId,
          label: [transcript.type, transcript.description].filter(Boolean).join(" · ") || "Subagent",
          open: transcript.open,
        })),
        stopped,
      ).catch(() => null)
    : null;
  const tail = page.entries.map((entry) => entry.item as AgentTimelineItem);
  const narration = latestNarration(tail);
  const subagents = mergeSubagents(
    tail,
    transcripts,
    stopped,
    session ?? NO_LIVE_COMMANDS,
  );
  for (let pageCount = 1; ; pageCount += 1) {
    const todo = findLastTodo(page.entries.map((entry) => entry.item as AgentTimelineItem));
    if (todo) {
      return { tasks: todo.map(toProgressTask), subagents, session, narration };
    }
    if (!page.hasOlder || !page.startCursor || pageCount >= MAX_TIMELINE_PAGES) {
      return { tasks: [], subagents, session, narration };
    }
    page = await timeline.refetch({ direction: "before", cursor: page.startCursor, limit: TIMELINE_PAGE_SIZE });
  }
}

/**
 * Joins the timeline's subagent calls with Claude's transcripts by tool-use id. Lists every running
 * subagent, then the most recently finished ones.
 */
function mergeSubagents(
  items: AgentTimelineItem[],
  transcripts: SubagentTranscript[],
  stopped: boolean,
  live: LiveCommands,
): SubagentProgress[] {
  const byToolUse = new Map(transcripts.filter((t) => t.toolUseId).map((t) => [t.toolUseId as string, t]));
  const merged = new Map<string, SubagentProgress>();
  for (const item of items) {
    if (item.type !== "tool_call" || item.detail.type !== "sub_agent") {
      continue;
    }
    const transcript = byToolUse.get(item.callId) ?? null;
    merged.delete(item.callId);
    merged.set(item.callId, toSubagent(item.callId, item.status, item.detail, transcript, stopped, live));
  }
  for (const transcript of transcripts) {
    const key = transcript.toolUseId ?? transcript.agentId;
    if (!merged.has(key)) {
      merged.set(key, fromTranscript(transcript, stopped, live));
    }
  }
  const all = markWaitingOnNested([...merged.values()]);
  const running = all
    .filter((subagent) => subagent.status === "running")
    .sort((a, b) => (a.startedAt ?? "").localeCompare(b.startedAt ?? ""));
  const finished = all
    .filter((subagent) => subagent.status !== "running")
    .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""))
    .slice(0, MAX_FINISHED_SUBAGENTS);
  return [...running, ...finished];
}

function toSubagent(
  id: string,
  callStatus: ToolCallItem["status"],
  detail: SubagentDetail,
  transcript: SubagentTranscript | null,
  stopped: boolean,
  live: LiveCommands,
): SubagentProgress {
  if (!transcript) {
    const status = callStatus === "running" && stopped ? "canceled" : callStatus;
    return { ...emptyDetail(), id, type: detail.subAgentType?.trim() || null, description: detail.description?.trim() || null, status };
  }
  return {
    ...transcriptFields(transcript, transcriptStatus(transcript, callStatus, stopped), live),
    id,
    type: detail.subAgentType?.trim() || transcript.type,
    description: detail.description?.trim() || transcript.description,
  };
}

/** A subagent whose call is on an older timeline page. */
function fromTranscript(transcript: SubagentTranscript, stopped: boolean, live: LiveCommands): SubagentProgress {
  return {
    ...transcriptFields(transcript, transcriptStatus(transcript, "completed", stopped), live),
    id: transcript.toolUseId ?? transcript.agentId,
    type: transcript.type,
    description: transcript.description,
  };
}

/**
 * The tool call's status can't be trusted on its own: a background subagent's call completes as
 * soon as it starts. The transcript says whether the subagent has given its final answer. One that
 * hasn't is still running, possibly stalled, until its agent closes.
 */
function transcriptStatus(
  transcript: SubagentTranscript,
  callStatus: ToolCallItem["status"],
  stopped: boolean,
): SubagentProgress["status"] {
  if (callStatus === "failed" || callStatus === "canceled") {
    return callStatus;
  }
  if (transcript.finished) {
    return "completed";
  }
  return stopped || quietFor(transcript.lastActivityAt) >= ABANDONED_SUBAGENT_MS ? "canceled" : "running";
}

function transcriptFields(
  transcript: SubagentTranscript,
  status: SubagentProgress["status"],
  live: LiveCommands,
) {
  const isRunning = status === "running";
  const current = isRunning ? currentActivity(transcript.open, transcript.lastActivityAt, live, transcript.agentId) : null;
  const quietSince = latest(transcript.lastActivityAt, current?.output?.lastOutputAt ?? null, allowedUntil(transcript.open));
  return {
    status,
    stalled: isRunning && quietFor(quietSince) >= STALL_AFTER_MS,
    nested: transcript.nested,
    model: transcript.model,
    narration: transcript.narration,
    steps: transcript.steps,
    startedAt: transcript.startedAt,
    lastActivityAt: transcript.lastActivityAt,
    endedAt: status === "running" ? null : (transcript.endedAt ?? transcript.lastActivityAt),
    current,
    recentSteps: transcript.recentSteps,
    tasks: transcript.tasks,
    result: transcript.result,
  };
}

/** A subagent waiting on a nested subagent that is still working is not stalled itself. */
function markWaitingOnNested(subagents: SubagentProgress[]): SubagentProgress[] {
  const busyNested = subagents.some((subagent) => subagent.nested && subagent.status === "running" && !subagent.stalled);
  return subagents.map((subagent) =>
    subagent.stalled && busyNested && subagent.current?.step && SUBAGENT_TOOLS.has(subagent.current.step.tool)
      ? { ...subagent, stalled: false }
      : subagent,
  );
}

function emptyDetail() {
  return {
    stalled: false,
    nested: false,
    model: null,
    narration: null,
    steps: null,
    startedAt: null,
    lastActivityAt: null,
    endedAt: null,
    current: null,
    recentSteps: [],
    tasks: [],
    result: null,
  };
}

/**
 * What a running agent or subagent is doing: its open call, keyed in `live` by call id for an agent
 * or by subagent id for a subagent, or the model writing its next step since its last activity.
 */
function currentActivity(open: OpenCall | null, lastActivityAt: string | null, live: LiveCommands, key?: string): CurrentActivity {
  if (!open) {
    return { step: null, since: lastActivityAt, output: null, typicalMs: null };
  }
  return {
    step: { tool: open.tool, summary: open.summary, at: open.at },
    since: open.at,
    output: live.foreground.get(key ?? open.id) ?? null,
    typicalMs: live.typical.get(key ?? open.id) ?? null,
  };
}

/**
 * Whether the agent could use a nudge, and what it should look at. A stalled running agent always
 * qualifies. An idle one qualifies when it missed something, a stalled subagent or subagents and
 * background commands that finished after its turn ended, or, less urgently, has tasks still open.
 */
function nudgeFor(agent: AgentProgress, turnEndedAt: string | null): AgentNudge | null {
  const openTasks = agent.tasks.filter((task) => task.status !== "completed");
  const stalledSubagents = agent.subagents.filter((subagent) => subagent.stalled);
  const endedAfterTurn = (at: string | null) => turnEndedAt !== null && at !== null && at > turnEndedAt;
  const unseenSubagents = agent.subagents.filter(
    (subagent) => subagent.status !== "running" && endedAfterTurn(subagent.lastActivityAt),
  );
  const unseenCommands = agent.backgroundTasks.filter((task) => task.status !== "running" && endedAfterTurn(task.endedAt));
  const runningCommands = agent.backgroundTasks
    .filter((task) => task.status === "running")
    .reduce((sum, task) => sum + task.count, 0);

  // The current step goes first: the panel drops it from the list since its Now line shows it.
  const details: string[] = [];
  if (agent.current?.step) {
    const output = agent.current.output;
    details.push(
      `Waiting ${ago(agent.current.since)} on ${stepText(agent.current.step.tool, agent.current.step.summary)}` +
        (output ? `, last output ${output.lastOutputAt ? `${ago(output.lastOutputAt)} ago` : "none yet"}` : ""),
    );
  } else if (agent.current) {
    details.push(`No new step for ${ago(agent.current.since)}`);
  }
  if (stalledSubagents.length > 0) {
    details.push(`${countLabel(stalledSubagents.length, "subagent")} quiet for a while: ${nameList(stalledSubagents.map(subagentName))}`);
  }
  if (unseenSubagents.length > 0) {
    details.push(`${countLabel(unseenSubagents.length, "subagent")} finished after your turn ended: ${nameList(unseenSubagents.map(subagentName))}`);
  }
  if (unseenCommands.length > 0) {
    const failed = unseenCommands.filter((task) => task.status === "failed").length;
    details.push(
      `${countLabel(unseenCommands.length, "background command")} ended after your turn ended${failed > 0 ? `, ${failed} failed` : ""}: ` +
        nameList(unseenCommands.map(commandName)),
    );
  }
  if (agent.status === "idle" && runningCommands > 0) {
    details.push(`${countLabel(runningCommands, "background command")} still running`);
  }
  if (openTasks.length > 0) {
    details.push(`${countLabel(openTasks.length, "task")} still open: ${nameList(openTasks.map((task) => task.text))}`);
  }

  if (agent.stalled) {
    return { reason: "stalled", details };
  }
  if (agent.status !== "idle") {
    return null;
  }
  if (stalledSubagents.length > 0 || unseenSubagents.length > 0 || unseenCommands.length > 0) {
    return { reason: "missed-results", details };
  }
  return openTasks.length > 0 ? { reason: "open-tasks", details } : null;
}

function nudgeMessage(nudge: AgentNudge | null, interrupted: boolean): string {
  const opening = interrupted
    ? "Your last step looked stuck, so it was interrupted from the workspace progress panel."
    : nudge?.reason === "stalled"
      ? "Check-in from the workspace progress panel: nothing has happened for a while."
      : nudge?.reason === "missed-results"
        ? "Check-in from the workspace progress panel: work you started has results you haven't looked at."
        : nudge?.reason === "open-tasks"
          ? "Check-in from the workspace progress panel: you still have open tasks."
          : "Check-in from the workspace progress panel.";
  const closing = interrupted
    ? "Work out why it hung. Re-run a long command in the background or try another approach, then carry on with the task."
    : "Check how these are going and carry on with the task. If something is stuck, say what it is and try another way.";
  return [opening, ...(nudge?.details ?? []).map((line) => `- ${line}`), closing].join("\n");
}

/**
 * A foreground command can't outlast its timeout, since Claude Code then moves it to the background,
 * so until then a quiet one is a long run, not a hang.
 */
function allowedUntil(open: OpenCall | null): string | null {
  const startMs = open?.tool === "Bash" && open.at ? Date.parse(open.at) : NaN;
  return Number.isNaN(startMs) ? null : new Date(startMs + (open?.timeoutMs ?? BASH_DEFAULT_TIMEOUT_MS)).toISOString();
}

/** Up to a few quoted names, repeats shown once with a count, then how many more there are. */
function nameList(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const shown = [...counts].slice(0, NUDGE_NAMES).map(([name, count]) => `"${truncate(name, 60)}"${count > 1 ? ` ×${count}` : ""}`);
  const more = counts.size - shown.length;
  return shown.join(", ") + (more > 0 ? ` and ${more} more` : "");
}

function commandName(task: BackgroundTask): string {
  return task.description ?? task.command ?? task.id;
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function subagentName(subagent: SubagentProgress): string {
  return [subagent.type, subagent.description].filter(Boolean).join(" · ") || "Subagent";
}

function stepText(tool: string, summary: string | null): string {
  return summary ? `${tool} \`${summary}\`` : tool;
}

/** The newest of several timestamps. */
function latest(...values: (string | null | undefined)[]): string | null {
  let best: { at: string; ms: number } | null = null;
  for (const value of values) {
    const ms = value ? Date.parse(value) : NaN;
    if (value && !Number.isNaN(ms) && (!best || ms > best.ms)) {
      best = { at: value, ms };
    }
  }
  return best?.at ?? null;
}

function quietFor(since: string | null): number {
  const ms = since ? Date.parse(since) : NaN;
  return Number.isNaN(ms) ? 0 : Date.now() - ms;
}

function ago(since: string | null): string {
  const minutes = Math.round(quietFor(since) / 60_000);
  return minutes < 1 ? "under a minute" : minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** What the agent last said it is doing: the opening of its newest message on the timeline. */
function latestNarration(items: AgentTimelineItem[]): string | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item?.type === "assistant_message") {
      const narration = narrationOf(item.text);
      if (narration) {
        return narration;
      }
    } else if (item?.type === "user_message") {
      // A newer prompt means the agent hasn't said anything about the work it is on now.
      return null;
    }
  }
  return null;
}

function findLastTodo(items: AgentTimelineItem[]): AgentTaskItem[] | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item?.type === "todo") {
      return item.items;
    }
  }
  return null;
}

function toProgressTask(task: AgentTaskItem): ProgressTask {
  return {
    text: task.text,
    activeText: task.activeForm?.trim() || null,
    status: task.status ?? (task.completed ? "completed" : "pending"),
  };
}
