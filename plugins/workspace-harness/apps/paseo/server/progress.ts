import type { PluginHandlerContext, PluginLifecycleEvents } from "@getpaseo/plugin/server";
import type { AgentProgress, BackgroundTask, ProgressTask, SubagentProgress } from "../shared/progress";
import { readBackgroundTasks } from "./background-tasks";
import { listSavedPlans } from "./core/plans.mts";
import { readSessionSubagents, type SubagentTranscript } from "./subagent-transcripts";

// Derived from the host-provided plugin SDK; a Git install has no node_modules for @getpaseo/protocol.
type PaseoApi = PluginHandlerContext["paseo"];
type AgentTimelineItem = PluginLifecycleEvents["agent.turn_ended"]["timeline"][number];
type AgentTaskItem = Extract<AgentTimelineItem, { type: "todo" }>["items"][number];
type ToolCallItem = Extract<AgentTimelineItem, { type: "tool_call" }>;
type SubagentDetail = Extract<ToolCallItem["detail"], { type: "sub_agent" }>;

const AGENT_PAGE_SIZE = 200;
const MAX_AGENT_PAGES = 10;
const TIMELINE_PAGE_SIZE = 200;
const MAX_FINISHED_SUBAGENTS = 5;
const MAX_TIMELINE_PAGES = 5;
/** An unfinished transcript that hasn't changed for this long is treated as stopped. */
const STALE_TRANSCRIPT_MS = 10 * 60_000;

interface WorkspaceProgressInput {
  workspaceId: string;
  cwd: string;
}

export async function readWorkspaceProgress(paseo: PaseoApi, { workspaceId, cwd }: WorkspaceProgressInput) {
  const agents = (await listActiveAgents(paseo)).filter((agent) => agent.workspaceId === workspaceId);

  const [progress, plans] = await Promise.all([
    Promise.all(
      agents.map(
        async (agent): Promise<AgentProgress> => ({
          id: agent.id,
          title: agent.title ?? null,
          provider: agent.provider,
          status: agent.status,
          ...(await readAgentActivity(paseo, agent.id, claudeSessionId(agent), isStopped(agent.status))),
        }),
      ),
    ),
    listSavedPlans(cwd),
  ]);
  return { agents: progress, plans };
}

/** The agent directory has no workspace filter and is paged, so every page is read. */
async function listActiveAgents(paseo: PaseoApi) {
  const agents = [];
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

/**
 * Claude agents expose the session whose subagent transcripts hold the per-subagent detail.
 * `runtimeInfo.sessionId` stays null until the agent's first turn ends, so the persistence handle,
 * which is set as soon as the session starts, is read first.
 */
function claudeSessionId(agent: {
  provider: string;
  persistence?: { sessionId?: string | null } | null;
  runtimeInfo?: { sessionId?: string | null } | null;
}): string | null {
  const isClaude = agent.provider === "claude" || agent.provider.startsWith("claude/");
  return isClaude ? (agent.persistence?.sessionId ?? agent.runtimeInfo?.sessionId ?? null) : null;
}

/**
 * A closed agent's session has ended, and its background commands with it. An agent in `error` may
 * still have commands running, so those are left to the stale-output check.
 */
function isStopped(status: string): boolean {
  return status === "closed";
}

/**
 * The newest `todo` timeline item is the agent's current task list. Subagent status comes from
 * the most recent page; their steps, tasks and results, and every background command, come from
 * Claude's transcripts.
 */
async function readAgentActivity(
  paseo: PaseoApi,
  agentId: string,
  sessionId: string | null,
  stopped: boolean,
): Promise<{ tasks: ProgressTask[]; subagents: SubagentProgress[]; backgroundTasks: BackgroundTask[] }> {
  const timeline = paseo.agents.ref(agentId).timeline;
  let page = await timeline.refetch({ direction: "tail", limit: TIMELINE_PAGE_SIZE });
  const transcripts = sessionId ? await readSessionSubagents(sessionId).catch(() => []) : [];
  const subagents = mergeSubagents(page.entries.map((entry) => entry.item as AgentTimelineItem), transcripts);
  const subagentSources = transcripts.map((transcript) => ({
    agentId: transcript.agentId,
    label: [transcript.type, transcript.description].filter(Boolean).join(" · ") || "Subagent",
  }));
  const backgroundTasks = sessionId
    ? await readBackgroundTasks(sessionId, subagentSources, stopped).catch(() => [])
    : [];
  for (let pageCount = 1; ; pageCount += 1) {
    const todo = findLastTodo(page.entries.map((entry) => entry.item as AgentTimelineItem));
    if (todo) {
      return { tasks: todo.map(toProgressTask), subagents, backgroundTasks };
    }
    if (!page.hasOlder || !page.startCursor || pageCount >= MAX_TIMELINE_PAGES) {
      return { tasks: [], subagents, backgroundTasks };
    }
    page = await timeline.refetch({ direction: "before", cursor: page.startCursor, limit: TIMELINE_PAGE_SIZE });
  }
}

/**
 * Joins the timeline's subagent calls with Claude's transcripts by tool-use id. Lists every running
 * subagent, then the most recently finished ones.
 */
function mergeSubagents(items: AgentTimelineItem[], transcripts: SubagentTranscript[]): SubagentProgress[] {
  const byToolUse = new Map(transcripts.filter((t) => t.toolUseId).map((t) => [t.toolUseId as string, t]));
  const merged = new Map<string, SubagentProgress>();
  for (const item of items) {
    if (item.type !== "tool_call" || item.detail.type !== "sub_agent") {
      continue;
    }
    merged.delete(item.callId);
    merged.set(item.callId, toSubagent(item.callId, item.status, item.detail, byToolUse.get(item.callId) ?? null));
  }
  for (const transcript of transcripts) {
    const key = transcript.toolUseId ?? transcript.agentId;
    if (!merged.has(key)) {
      merged.set(key, fromTranscript(transcript));
    }
  }
  const all = [...merged.values()];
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
  status: ToolCallItem["status"],
  detail: SubagentDetail,
  transcript: SubagentTranscript | null,
): SubagentProgress {
  return {
    ...(transcript ? transcriptFields(transcript) : emptyDetail()),
    id,
    type: detail.subAgentType?.trim() || transcript?.type || null,
    description: detail.description?.trim() || transcript?.description || null,
    status: transcript ? transcriptStatus(transcript, status) : status,
  };
}

/**
 * The tool call's status can't be trusted on its own: a background subagent's call completes as
 * soon as it starts. The transcript says whether the subagent has given its final answer.
 */
function transcriptStatus(transcript: SubagentTranscript, callStatus: ToolCallItem["status"]): SubagentProgress["status"] {
  if (callStatus === "failed" || callStatus === "canceled") {
    return callStatus;
  }
  if (transcript.finished) {
    return "completed";
  }
  const lastActivity = transcript.lastActivityAt ? Date.parse(transcript.lastActivityAt) : 0;
  return Date.now() - lastActivity < STALE_TRANSCRIPT_MS ? "running" : "canceled";
}

/** A subagent whose call is on an older timeline page. */
function fromTranscript(transcript: SubagentTranscript): SubagentProgress {
  return {
    ...transcriptFields(transcript),
    id: transcript.toolUseId ?? transcript.agentId,
    type: transcript.type,
    description: transcript.description,
    status: transcriptStatus(transcript, "completed"),
  };
}

function transcriptFields(transcript: SubagentTranscript) {
  return {
    nested: transcript.nested,
    steps: transcript.steps,
    startedAt: transcript.startedAt,
    lastActivityAt: transcript.lastActivityAt,
    recentSteps: transcript.recentSteps,
    tasks: transcript.tasks,
    result: transcript.result,
  };
}

function emptyDetail() {
  return { nested: false, steps: null, startedAt: null, lastActivityAt: null, recentSteps: [], tasks: [], result: null };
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
