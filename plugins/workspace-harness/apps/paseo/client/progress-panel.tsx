import { type PluginWorkspacePanelProps, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { DEFAULT_MONO_FONT_STACK } from "../shared/appearance";
import {
  type AgentProgress,
  type BackgroundTask,
  type BuildProgress,
  type ProgressTask,
  type SavedPlan,
  type SubagentProgress,
  type SubagentStep,
  workspaceProgress,
} from "../shared/progress";

const REFRESH_INTERVAL_MS = 3_000;
/** Marks output text as code, so Paseo keeps a custom interface font off it; see the Changes panel. */
const CODE_SURFACE = { dataSet: { pmono: "" } } as object;
const MONO_FONT = Platform.select({ ios: "Menlo", android: "monospace", default: DEFAULT_MONO_FONT_STACK });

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
  const activeAgents = agents.filter(
    (agent) => agent.tasks.length > 0 || agent.subagents.length > 0 || agent.backgroundTasks.length > 0,
  );
  const allTasks = activeAgents.flatMap((agent) => agent.tasks);
  const doneCount = allTasks.filter((task) => task.status === "completed").length;
  const allSubagents = activeAgents.flatMap((agent) => agent.subagents);
  const runningSubagents = allSubagents.filter((sub) => sub.status === "running").length;
  const subagentSteps = allSubagents.reduce((sum, sub) => sum + (sub.steps ?? 0), 0);
  const runningBackground = activeAgents
    .flatMap((agent) => agent.backgroundTasks)
    .filter((task) => task.status === "running").length;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen}>
      <Text style={styles.summary} accessibilityRole="header">
        {summaryLine(allTasks.length, doneCount, activeAgents.length, runningSubagents, subagentSteps, runningBackground)}
      </Text>
      {activeAgents.length === 0 ? (
        <Text style={styles.muted}>
          Task lists, subagents and background commands appear here when agents in this workspace plan, delegate or run work in the background.
        </Text>
      ) : (
        activeAgents.map((agent) => <AgentSection key={agent.id} agent={agent} styles={styles} theme={theme} />)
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
        {agent.tasks.length > 0 ? (
          <Text style={styles.muted}>
            {done}/{agent.tasks.length}
          </Text>
        ) : null}
      </View>
      {agent.tasks.map((task, index) => (
        <TaskRow key={`${index}-${task.text}`} task={task} styles={styles} />
      ))}
      {agent.subagents.length > 0 ? (
        <View style={styles.subagents}>
          <Text style={styles.subheading}>Subagents</Text>
          {agent.subagents.map((subagent) => (
            <SubagentRow key={subagent.id} subagent={subagent} styles={styles} theme={theme} />
          ))}
        </View>
      ) : null}
      {agent.backgroundTasks.length > 0 ? (
        <View style={styles.subagents}>
          <Text style={styles.subheading}>Background</Text>
          {agent.backgroundTasks.map((task) => (
            <BackgroundTaskRow key={task.id} task={task} styles={styles} theme={theme} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function SubagentRow({ subagent, styles, theme }: { subagent: SubagentProgress; styles: Styles; theme: Theme }) {
  const [expanded, setExpanded] = useState(false);
  const isRunning = subagent.status === "running";
  const title = [subagent.type, subagent.description].filter(Boolean).join(" · ") || "Subagent";
  const current = isRunning ? subagent.recentSteps.at(-1) : undefined;
  const meta = [
    subagent.status,
    subagent.steps !== null ? countLabel(subagent.steps, "step") : null,
    durationLabel(subagent, isRunning),
  ]
    .filter(Boolean)
    .join(" · ");
  const canExpand = subagent.recentSteps.length > 0;
  return (
    <View style={styles.subagent}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${meta}${canExpand ? `, ${expanded ? "hide" : "show"} steps` : ""}`}
        accessibilityState={{ expanded }}
        disabled={!canExpand}
        onPress={() => setExpanded((value) => !value)}
        style={styles.taskRow}
      >
        <View style={[styles.dot, styles.subagentDot, { backgroundColor: subagentColor(subagent.status, theme) }]} />
        <View style={styles.subagentText}>
          <Text style={isRunning ? styles.task : styles.taskMuted} numberOfLines={2}>
            {subagent.nested ? "↳ " : ""}
            {title}
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {meta}
          </Text>
          {current ? (
            <Text style={styles.current} numberOfLines={1}>
              {stepLabel(current)}
            </Text>
          ) : null}
        </View>
        {canExpand ? <Text style={styles.muted}>{expanded ? "▾" : "▸"}</Text> : null}
      </Pressable>
      {subagent.tasks.length > 0 ? (
        <View style={styles.indented}>
          {subagent.tasks.map((task, index) => (
            <TaskRow key={`${index}-${task.text}`} task={task} styles={styles} />
          ))}
        </View>
      ) : null}
      {!isRunning && subagent.result ? (
        <Text style={[styles.muted, styles.indented]} numberOfLines={expanded ? undefined : 2}>
          {subagent.result}
        </Text>
      ) : null}
      {expanded ? (
        <View style={styles.indented}>
          {subagent.recentSteps.map((step, index) => (
            <View key={`${index}-${step.at}`} style={styles.stepRow}>
              <Text style={styles.stepTime}>{timeLabel(step.at)}</Text>
              <Text style={styles.stepText} numberOfLines={2}>
                {stepLabel(step)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function BackgroundTaskRow({ task, styles, theme }: { task: BackgroundTask; styles: Styles; theme: Theme }) {
  const [expanded, setExpanded] = useState(false);
  const isRunning = task.status === "running";
  const title = task.description ?? task.command ?? (task.kind === "monitor" ? "Monitor" : "Background command");
  const current = isRunning
    ? (task.kind === "monitor" ? task.latestEvent : (task.build?.currentStep ?? task.outputTail.at(-1)))
    : null;
  const meta = [
    task.kind === "monitor" ? "monitor" : "shell",
    backgroundStatus(task),
    backgroundDuration(task, isRunning),
    task.startedBy ? `by ${task.startedBy}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const canExpand = task.command !== null || task.outputTail.length > 0 || task.latestEvent !== null;
  return (
    <View style={styles.subagent}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${meta}${canExpand ? `, ${expanded ? "hide" : "show"} output` : ""}`}
        accessibilityState={{ expanded }}
        disabled={!canExpand}
        onPress={() => setExpanded((value) => !value)}
        style={styles.taskRow}
      >
        <View style={[styles.dot, styles.subagentDot, { backgroundColor: subagentColor(task.status, theme) }]} />
        <View style={styles.subagentText}>
          <Text style={isRunning ? styles.task : styles.taskMuted} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {meta}
          </Text>
          {task.build ? <BuildLine build={task.build} styles={styles} theme={theme} /> : null}
          {current ? (
            <Text {...CODE_SURFACE} style={[styles.current, styles.code]} numberOfLines={1}>
              {current}
            </Text>
          ) : null}
        </View>
        {canExpand ? <Text style={styles.muted}>{expanded ? "▾" : "▸"}</Text> : null}
      </Pressable>
      {task.build && task.build.firstErrors.length > 0 ? (
        <View style={styles.indented}>
          {task.build.firstErrors.map((error) => (
            <Text key={error} {...CODE_SURFACE} style={[styles.error, styles.code]} numberOfLines={expanded ? undefined : 2}>
              {error}
            </Text>
          ))}
        </View>
      ) : null}
      {expanded ? (
        <View style={styles.indented}>
          {task.logFile ? (
            <Text {...CODE_SURFACE} style={[styles.muted, styles.code]}>
              log: {task.logFile}
            </Text>
          ) : null}
          {task.command && task.command !== title ? (
            <Text {...CODE_SURFACE} style={[styles.muted, styles.code]}>
              $ {task.command}
            </Text>
          ) : null}
          {task.kind === "monitor" && task.latestEvent ? (
            <Text {...CODE_SURFACE} style={[styles.stepText, styles.code]}>
              {task.latestEvent}
            </Text>
          ) : null}
          {task.outputTail.length > 0 ? (
            <View {...CODE_SURFACE} style={styles.output}>
              {task.outputTail.map((line, index) => (
                <Text key={`${index}-${line}`} {...CODE_SURFACE} style={[styles.stepText, styles.code]} numberOfLines={2}>
                  {line}
                </Text>
              ))}
            </View>
          ) : null}
          {!isRunning && task.summary ? <Text style={styles.muted}>{task.summary}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The build's result, or how far it has got: compile steps, errors, warnings and tests. */
function BuildLine({ build, styles, theme }: { build: BuildProgress; styles: Styles; theme: Theme }) {
  const failed = build.errors > 0 || build.result?.includes("FAILED") === true;
  const color = failed
    ? theme.colors.statusDanger
    : build.result?.includes("SUCCEEDED")
      ? theme.colors.statusSuccess
      : theme.colors.foregroundMuted;
  const parts = [
    build.result,
    build.compileSteps > 0 ? countLabel(build.compileSteps, "compile step") : null,
    countLabel(build.errors, "error"),
    build.warnings > 0 ? countLabel(build.warnings, "warning") : null,
    build.tests,
  ];
  return (
    <Text style={[styles.muted, { color }]} numberOfLines={2}>
      {parts.filter(Boolean).join(" · ")}
    </Text>
  );
}

/** A command that ended without finishing was stopped: killed, ended with its session, or gone quiet. */
function backgroundStatus(task: BackgroundTask): string {
  const status = task.status === "canceled" ? "stopped" : task.status;
  return task.exitCode !== null && task.exitCode !== 0 ? `${status}, exit ${task.exitCode}` : status;
}

/** How long a command ran; for a running one, also how long its output has been quiet. */
function backgroundDuration(task: BackgroundTask, isRunning: boolean): string | null {
  const start = task.startedAt ? Date.parse(task.startedAt) : NaN;
  if (Number.isNaN(start)) {
    return null;
  }
  if (!isRunning) {
    const end = Date.parse(task.endedAt ?? task.lastOutputAt ?? "");
    return Number.isNaN(end) ? null : formatDuration(end - start);
  }
  const lastOutput = task.lastOutputAt ? Date.parse(task.lastOutputAt) : NaN;
  const quiet = Number.isNaN(lastOutput) ? 0 : Date.now() - Math.max(lastOutput, start);
  const elapsed = formatDuration(Date.now() - start);
  return quiet > 30_000 && task.kind === "shell" ? `${elapsed}, no output for ${formatDuration(quiet)}` : elapsed;
}

function stepLabel(step: SubagentStep): string {
  return step.summary ? `${step.tool} · ${step.summary}` : step.tool;
}

function timeLabel(at: string | null): string {
  if (!at) {
    return "";
  }
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Elapsed time for a finished subagent; for a running one, also how long it has been quiet. */
function durationLabel(subagent: SubagentProgress, isRunning: boolean): string | null {
  const start = subagent.startedAt ? Date.parse(subagent.startedAt) : NaN;
  const last = subagent.lastActivityAt ? Date.parse(subagent.lastActivityAt) : NaN;
  if (Number.isNaN(start)) {
    return null;
  }
  if (!isRunning) {
    return Number.isNaN(last) ? null : formatDuration(last - start);
  }
  const quiet = Number.isNaN(last) ? 0 : Date.now() - last;
  const elapsed = formatDuration(Date.now() - start);
  return quiet > 30_000 ? `${elapsed}, idle ${formatDuration(quiet)}` : elapsed;
}

function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ${seconds % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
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

function subagentColor(status: SubagentProgress["status"], theme: Theme): string {
  switch (status) {
    case "running":
      return theme.colors.accent;
    case "completed":
      return theme.colors.statusSuccess;
    case "failed":
      return theme.colors.statusDanger;
    default:
      return theme.colors.foregroundMuted;
  }
}

function summaryLine(
  taskCount: number,
  doneCount: number,
  agentCount: number,
  runningSubagents: number,
  subagentSteps: number,
  runningBackground: number,
): string {
  const parts: string[] = [];
  if (taskCount > 0) {
    parts.push(`${doneCount}/${taskCount} tasks done across ${countLabel(agentCount, "agent")}`);
  }
  if (runningSubagents > 0) {
    parts.push(`${countLabel(runningSubagents, "subagent")} running`);
  }
  if (subagentSteps > 0) {
    parts.push(`${countLabel(subagentSteps, "subagent step")}`);
  }
  if (runningBackground > 0) {
    parts.push(`${countLabel(runningBackground, "background command")} running`);
  }
  return parts.length > 0 ? parts.join(" · ") : "No task lists yet";
}

function countLabel(count: number, noun: string): string {
  return `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;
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
    taskMuted: { flex: 1, color: colors.foregroundMuted, fontSize: 14 },
    subagents: { gap: 6, marginTop: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
    subheading: { color: colors.foregroundMuted, fontSize: 12, fontWeight: "600" as const },
    subagentDot: { marginTop: 5 },
    subagentText: { flex: 1, gap: 2 },
    subagent: { gap: 4 },
    current: { color: colors.accent, fontSize: 13 },
    indented: { marginLeft: 16, gap: 4 },
    stepRow: { flexDirection: "row" as const, gap: 8 },
    stepTime: { color: colors.foregroundMuted, fontSize: 12, minWidth: compact ? 56 : 64 },
    stepText: { flex: 1, color: colors.foreground, fontSize: 13 },
    code: { fontFamily: MONO_FONT, fontSize: 12 },
    output: {
      gap: 2,
      padding: 8,
      borderRadius: 6,
      backgroundColor: colors.surface0,
    },
    taskDone: { flex: 1, color: colors.foregroundMuted, fontSize: 14, textDecorationLine: "line-through" as const },
    markDone: { color: colors.statusSuccess, fontSize: 14 },
    markActive: { color: colors.accent, fontSize: 14 },
    muted: { color: colors.foregroundMuted, fontSize: 13 },
    error: { color: colors.statusDanger, fontSize: 14 },
  };
}
