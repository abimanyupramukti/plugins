import { type PluginWorkspacePanelProps, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import { type AgentProgress, type ProgressTask, type SavedPlan, workspaceProgress } from "../shared/progress";

const REFRESH_INTERVAL_MS = 3_000;

type Theme = PluginWorkspacePanelProps["theme"];

export function ProgressPanel({ theme, layout, workspaceId }: PluginWorkspacePanelProps) {
  const cwd = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const fetchProgress = useRpc(workspaceProgress);
  const styles = useMemo(() => makeStyles(theme, layout.compact), [theme, layout.compact]);
  const query = useQuery({
    queryKey: ["workspace-progress", workspaceId, cwd],
    queryFn: () => fetchProgress({ workspaceId, cwd: cwd ?? "" }),
    enabled: cwd !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  if (query.isPending) {
    return (
      <View style={styles.screen}>
        <Text style={styles.muted}>Loading progress…</Text>
      </View>
    );
  }
  if (query.isError) {
    return (
      <View style={styles.screen}>
        <Text style={styles.error}>Could not load progress: {String(query.error)}</Text>
      </View>
    );
  }

  const { agents, plans } = query.data;
  const agentsWithTasks = agents.filter((agent) => agent.tasks.length > 0);
  const allTasks = agentsWithTasks.flatMap((agent) => agent.tasks);
  const doneCount = allTasks.filter((task) => task.status === "completed").length;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen}>
      <Text style={styles.summary} accessibilityRole="header">
        {allTasks.length > 0
          ? `${doneCount}/${allTasks.length} tasks done across ${countLabel(agentsWithTasks.length, "agent")}`
          : "No task lists yet"}
      </Text>
      {agentsWithTasks.length === 0 ? (
        <Text style={styles.muted}>Task lists appear here when agents in this workspace plan their work.</Text>
      ) : (
        agentsWithTasks.map((agent) => <AgentSection key={agent.id} agent={agent} styles={styles} theme={theme} />)
      )}
      <PlansSection plans={plans} styles={styles} />
    </ScrollView>
  );
}

function AgentSection({ agent, styles, theme }: { agent: AgentProgress; styles: Styles; theme: Theme }) {
  const done = agent.tasks.filter((task) => task.status === "completed").length;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={[styles.dot, { backgroundColor: statusColor(agent.status, theme) }]} />
        <Text style={styles.sectionTitle} numberOfLines={1}>
          {agent.title ?? `${agent.provider} agent`}
        </Text>
        <Text style={styles.muted}>
          {done}/{agent.tasks.length}
        </Text>
      </View>
      {agent.tasks.map((task, index) => (
        <TaskRow key={`${index}-${task.text}`} task={task} styles={styles} />
      ))}
    </View>
  );
}

function TaskRow({ task, styles }: { task: ProgressTask; styles: Styles }) {
  const isActive = task.status === "in_progress";
  const isDone = task.status === "completed";
  return (
    <View style={styles.taskRow} accessibilityLabel={`${task.text}, ${task.status.replace("_", " ")}`}>
      <Text style={isDone ? styles.markDone : isActive ? styles.markActive : styles.muted}>
        {isDone ? "✓" : isActive ? "●" : "○"}
      </Text>
      <Text style={isDone ? styles.taskDone : styles.task}>{isActive && task.activeText ? task.activeText : task.text}</Text>
    </View>
  );
}

function PlansSection({ plans, styles }: { plans: SavedPlan[]; styles: Styles }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Plans</Text>
      {plans.length === 0 ? (
        <Text style={styles.muted}>Approved plans are saved to .context/plans.</Text>
      ) : (
        plans.map((plan) => (
          <View key={plan.fileName} style={styles.taskRow}>
            <Text style={styles.task}>{plan.title}</Text>
            <Text style={styles.muted}>{new Date(plan.savedAt).toLocaleDateString()}</Text>
          </View>
        ))
      )}
    </View>
  );
}

function statusColor(status: string, theme: Theme): string {
  switch (status) {
    case "running":
    case "initializing":
      return theme.colors.accent;
    case "error":
      return theme.colors.statusDanger;
    case "idle":
      return theme.colors.statusSuccess;
    default:
      return theme.colors.foregroundMuted;
  }
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

type Styles = ReturnType<typeof makeStyles>;

function makeStyles(theme: Theme, compact: boolean) {
  const { colors } = theme;
  return {
    scroll: { flex: 1, backgroundColor: colors.surface0 },
    screen: { padding: compact ? 16 : 24, gap: compact ? 16 : 20, backgroundColor: colors.surface0 },
    summary: { color: colors.foreground, fontSize: compact ? 17 : 19, fontWeight: "600" as const },
    section: {
      gap: 8,
      padding: compact ? 12 : 16,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
    },
    sectionHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
    sectionTitle: { flex: 1, color: colors.foreground, fontSize: 15, fontWeight: "600" as const },
    dot: { width: 8, height: 8, borderRadius: 4 },
    taskRow: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 8 },
    task: { flex: 1, color: colors.foreground, fontSize: 14 },
    taskDone: { flex: 1, color: colors.foregroundMuted, fontSize: 14, textDecorationLine: "line-through" as const },
    markDone: { color: colors.statusSuccess, fontSize: 14 },
    markActive: { color: colors.accent, fontSize: 14 },
    muted: { color: colors.foregroundMuted, fontSize: 13 },
    error: { color: colors.statusDanger, fontSize: 14 },
  };
}
