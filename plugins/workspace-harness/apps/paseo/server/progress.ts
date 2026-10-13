import type { PluginHandlerContext, PluginLifecycleEvents } from "@getpaseo/plugin/server";
import type { AgentProgress, ProgressTask } from "../shared/progress";
import { listSavedPlans } from "./core/plans.mts";

// Derived from the host-provided plugin SDK; a Git install has no node_modules for @getpaseo/protocol.
type PaseoApi = PluginHandlerContext["paseo"];
type AgentTimelineItem = PluginLifecycleEvents["agent.turn_ended"]["timeline"][number];
type AgentTaskItem = Extract<AgentTimelineItem, { type: "todo" }>["items"][number];

const AGENT_PAGE_SIZE = 200;
const MAX_AGENT_PAGES = 10;
const TIMELINE_PAGE_SIZE = 200;
const MAX_TIMELINE_PAGES = 5;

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
          tasks: await readLatestTasks(paseo, agent.id),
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

/** The newest `todo` timeline item is the agent's current task list. */
async function readLatestTasks(paseo: PaseoApi, agentId: string): Promise<ProgressTask[]> {
  const timeline = paseo.agents.ref(agentId).timeline;
  let page = await timeline.refetch({ direction: "tail", limit: TIMELINE_PAGE_SIZE });
  for (let pageCount = 1; ; pageCount += 1) {
    const todo = findLastTodo(page.entries.map((entry) => entry.item as AgentTimelineItem));
    if (todo) {
      return todo.map(toProgressTask);
    }
    if (!page.hasOlder || !page.startCursor || pageCount >= MAX_TIMELINE_PAGES) {
      return [];
    }
    page = await timeline.refetch({ direction: "before", cursor: page.startCursor, limit: TIMELINE_PAGE_SIZE });
  }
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
