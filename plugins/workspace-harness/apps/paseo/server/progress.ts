import type { PluginHandlerContext, PluginLifecycleEvents } from "@getpaseo/plugin/server";
import {
  type AgentNudge,
  type AgentProgress,
  type CommandOutput,
  type CurrentActivity,
  type ProgressTask,
  STALL_AFTER_MS,
  type SubagentProgress,
} from "../shared/progress";
import { readSessionActivity, type SessionActivity } from "./background-tasks";
import { listSavedPlans } from "./core/plans.mts";
import { type OpenCall, readSessionSubagents, type SubagentTranscript } from "./subagent-transcripts";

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

interface WorkspaceProgressInput {
  workspaceId: string;
  cwd: string;
}

export async function readWorkspaceProgress(paseo: PaseoApi, { workspaceId, cwd }: WorkspaceProgressInput) {
  const agents = (await listActiveAgents(paseo)).filter((agent) => agent.workspaceId === workspaceId);
  const [progress, plans] = await Promise.all([
    Promise.all(agents.map((agent) => readAgentProgress(paseo, agent))),
    listSavedPlans(cwd),
  ]);
  return { agents: progress, plans };
}

/**
 * Wakes an agent up to check its progress. An idle agent gets a new turn; a running one gets the
 * message added to its current turn, or, with `interrupt`, has that turn stopped first.
 */
export async function nudgeAgent(
  paseo: PaseoApi,
  { agentId, interrupt }: { agentId: string; interrupt: boolean },
): Promise<{ sent: boolean; reason: string | null }> {
  const handle = paseo.agents.ref(agentId);
  await handle.refresh();
  const agent = handle.current();
  if (!agent || agent.status === "closed" || agent.archivedAt) {
    return { sent: false, reason: "The agent is closed." };
  }
  const progress = await readAgentProgress(paseo, agent);
  const running = agent.status === "running";
  await handle.send(nudgeMessage(progress, interrupt && running), running ? { activeTurnBehavior: interrupt ? "interrupt" : "steer" } : {});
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
  const { tasks, subagents, session } = await readAgentActivity(paseo, agent.id, claudeSessionId(agent), stopped);
  const lastActivityAt = latest(agent.updatedAt, session?.lastActivityAt ?? null);
  const current = running ? currentActivity(session?.open ?? null, session?.lastActivityAt ?? null, session?.foreground) : null;
  const busySubagent = subagents.some((subagent) => subagent.status === "running" && !subagent.stalled);
  const waitingOnSubagent = current?.step !== null && current?.step !== undefined && SUBAGENT_TOOLS.has(current.step.tool) && busySubagent;
  const quietSince = latest(lastActivityAt, current?.output?.lastOutputAt ?? null, current?.since ?? null);
  const stalled = running && !waitingOnPermission && !waitingOnSubagent && quietFor(quietSince) >= STALL_AFTER_MS;
  const backgroundTasks = session?.backgroundTasks ?? [];
  const progress: AgentProgress = {
    id: agent.id,
    title: agent.title ?? null,
    provider: agent.provider,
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
): Promise<{ tasks: ProgressTask[]; subagents: SubagentProgress[]; session: SessionActivity | null }> {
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
  const subagents = mergeSubagents(
    page.entries.map((entry) => entry.item as AgentTimelineItem),
    transcripts,
    stopped,
    session?.foreground ?? new Map(),
  );
  for (let pageCount = 1; ; pageCount += 1) {
    const todo = findLastTodo(page.entries.map((entry) => entry.item as AgentTimelineItem));
    if (todo) {
      return { tasks: todo.map(toProgressTask), subagents, session };
    }
    if (!page.hasOlder || !page.startCursor || pageCount >= MAX_TIMELINE_PAGES) {
      return { tasks: [], subagents, session };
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
  foreground: Map<string, CommandOutput>,
): SubagentProgress[] {
  const byToolUse = new Map(transcripts.filter((t) => t.toolUseId).map((t) => [t.toolUseId as string, t]));
  const merged = new Map<string, SubagentProgress>();
  for (const item of items) {
    if (item.type !== "tool_call" || item.detail.type !== "sub_agent") {
      continue;
    }
    const transcript = byToolUse.get(item.callId) ?? null;
    merged.delete(item.callId);
    merged.set(item.callId, toSubagent(item.callId, item.status, item.detail, transcript, stopped, foreground));
  }
  for (const transcript of transcripts) {
    const key = transcript.toolUseId ?? transcript.agentId;
    if (!merged.has(key)) {
      merged.set(key, fromTranscript(transcript, stopped, foreground));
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
  foreground: Map<string, CommandOutput>,
): SubagentProgress {
  if (!transcript) {
    const status = callStatus === "running" && stopped ? "canceled" : callStatus;
    return { ...emptyDetail(), id, type: detail.subAgentType?.trim() || null, description: detail.description?.trim() || null, status };
  }
  return {
    ...transcriptFields(transcript, transcriptStatus(transcript, callStatus, stopped), foreground),
    id,
    type: detail.subAgentType?.trim() || transcript.type,
    description: detail.description?.trim() || transcript.description,
  };
}

/** A subagent whose call is on an older timeline page. */
function fromTranscript(transcript: SubagentTranscript, stopped: boolean, foreground: Map<string, CommandOutput>): SubagentProgress {
  return {
    ...transcriptFields(transcript, transcriptStatus(transcript, "completed", stopped), foreground),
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
  foreground: Map<string, CommandOutput>,
) {
  const isRunning = status === "running";
  const current = isRunning ? currentActivity(transcript.open, transcript.lastActivityAt, foreground, transcript.agentId) : null;
  const quietSince = latest(transcript.lastActivityAt, current?.output?.lastOutputAt ?? null);
  return {
    status,
    stalled: isRunning && quietFor(quietSince) >= STALL_AFTER_MS,
    nested: transcript.nested,
    steps: transcript.steps,
    startedAt: transcript.startedAt,
    lastActivityAt: transcript.lastActivityAt,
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
    steps: null,
    startedAt: null,
    lastActivityAt: null,
    current: null,
    recentSteps: [],
    tasks: [],
    result: null,
  };
}

/**
 * What a running agent or subagent is doing: its open call, keyed in `foreground` by call id for an
 * agent or by subagent id for a subagent, or the model writing its next step since its last activity.
 */
function currentActivity(
  open: OpenCall | null,
  lastActivityAt: string | null,
  foreground: Map<string, CommandOutput> | undefined,
  key?: string,
): CurrentActivity {
  if (!open) {
    return { step: null, since: lastActivityAt, output: null };
  }
  return {
    step: { tool: open.tool, summary: open.summary, at: open.at },
    since: open.at,
    output: foreground?.get(key ?? open.id) ?? null,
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
  const runningCommands = agent.backgroundTasks.filter((task) => task.status === "running");

  const details: string[] = [];
  if (agent.current?.step) {
    const output = agent.current.output;
    details.push(
      `Waiting on ${stepText(agent.current.step.tool, agent.current.step.summary)} for ${ago(agent.current.since)}` +
        (output ? `, last output ${output.lastOutputAt ? `${ago(output.lastOutputAt)} ago` : "none yet"}` : ""),
    );
  } else if (agent.current) {
    details.push(`No new step for ${ago(agent.current.since)}`);
  }
  for (const subagent of stalledSubagents) {
    details.push(`Subagent "${subagentName(subagent)}" has been quiet for ${ago(subagent.lastActivityAt)}`);
  }
  for (const subagent of unseenSubagents) {
    details.push(`Subagent "${subagentName(subagent)}" ${subagent.status} after your turn ended`);
  }
  for (const task of unseenCommands) {
    details.push(`Background command "${task.description ?? task.command ?? task.id}" ${task.status}${task.exitCode ? ` with exit code ${task.exitCode}` : ""} after your turn ended`);
  }
  for (const task of runningCommands) {
    details.push(`Background command "${task.description ?? task.command ?? task.id}" still running for ${ago(task.startedAt)}`);
  }
  if (openTasks.length > 0) {
    details.push(`${openTasks.length} task${openTasks.length === 1 ? "" : "s"} still open: ${openTasks.map((task) => task.text).join("; ")}`);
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

function nudgeMessage(agent: AgentProgress, interrupted: boolean): string {
  const opening = interrupted
    ? "Your last step looked stuck, so it was interrupted from the workspace progress panel."
    : agent.nudge?.reason === "stalled"
      ? "Check-in from the workspace progress panel: nothing has happened for a while."
      : agent.nudge?.reason === "missed-results"
        ? "Check-in from the workspace progress panel: work you started has results you haven't looked at."
        : "Check-in from the workspace progress panel: you still have open tasks.";
  const details = agent.nudge?.details ?? [];
  const closing = interrupted
    ? "Work out why it hung. Re-run a long command in the background or try another approach, then carry on with the task."
    : "Check how these are going and carry on with the task. If something is stuck, say what it is and try another way.";
  return [opening, ...details.map((line) => `- ${line}`), closing].join("\n");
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
