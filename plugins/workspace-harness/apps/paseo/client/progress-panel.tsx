import { type PluginWorkspacePanelProps, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { DEFAULT_MONO_FONT_STACK } from "../shared/appearance";
import {
  type AgentProgress,
  type BackgroundTask,
  type BuildProgress,
  type CommandOutput,
  type CurrentActivity,
  nudgeAgent,
  type ProgressTask,
  type SavedPlan,
  STALL_AFTER_MS,
  type SubagentProgress,
  type SubagentStep,
  workspaceProgress,
} from "../shared/progress";

const REFRESH_INTERVAL_MS = 3_000;
/** Quiet time worth showing next to a running step, before it counts as stalled. */
const QUIET_SHOWN_AFTER_MS = 30_000;
const NOW_OUTPUT_LINES = 3;
const NUDGE_DETAIL_LINES = 4;
/** Marks output text as code, so Paseo keeps a custom interface font off it; see the Changes panel. */
const CODE_SURFACE = { dataSet: { pmono: "" } } as object;
const MONO_FONT = Platform.select({ ios: "Menlo", android: "monospace", default: DEFAULT_MONO_FONT_STACK });

type Theme = PluginWorkspacePanelProps["theme"];
type Tone = "accent" | "warning" | "danger" | "success" | "muted";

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
  // A closed agent with nothing to show is history; every other agent is listed, so none goes missing.
  const visible = agents
    .filter((agent) => agent.status !== "closed" || hasDetail(agent))
    .sort((a, b) => urgency(a) - urgency(b) || (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""));

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen}>
      <Overview agents={visible} styles={styles} theme={theme} />
      {visible.length === 0 ? (
        <Text style={styles.muted}>
          Agents in this workspace appear here with what they are doing now, their task lists, subagents and background commands.
        </Text>
      ) : (
        visible.map((agent) => <AgentCard key={agent.id} agent={agent} styles={styles} theme={theme} />)
      )}
      <PlansSection plans={plans} styles={styles} />
    </ScrollView>
  );
}

/** A headline that leads with what needs you, then counts as chips. */
function Overview({ agents, styles, theme }: { agents: AgentProgress[]; styles: Styles; theme: Theme }) {
  const stalled = agents.filter((agent) => agent.stalled).length;
  const permission = agents.filter((agent) => agent.attention === "permission").length;
  const missed = agents.filter((agent) => agent.nudge?.reason === "missed-results").length;
  const working = agents.filter((agent) => agent.status === "running").length;
  const subagents = agents.flatMap((agent) => agent.subagents).filter((subagent) => subagent.status === "running").length;
  const background = agents.flatMap((agent) => agent.backgroundTasks).filter((task) => task.status === "running").length;
  const tasks = agents.flatMap((agent) => agent.tasks);
  const done = tasks.filter((task) => task.status === "completed").length;

  const headline =
    stalled > 0
      ? `${countLabel(stalled, "agent")} may be stuck`
      : permission > 0
        ? `${countLabel(permission, "agent")} waiting for you`
        : working > 0
          ? `${countLabel(working, "agent")} working`
          : missed > 0
            ? `${countLabel(missed, "agent")} missed results`
            : agents.length > 0
              ? "All agents idle"
              : "No agents yet";
  const chips: { label: string; tone: Tone }[] = [
    { label: `${stalled} stalled`, tone: "warning" as const },
    { label: `${permission} need${permission === 1 ? "s" : ""} permission`, tone: "warning" as const },
    { label: `${missed} missed results`, tone: "warning" as const },
    { label: `${working} working`, tone: "accent" as const },
    { label: countLabel(subagents, "subagent") + " running", tone: "muted" as const },
    { label: countLabel(background, "background command") + " running", tone: "muted" as const },
  ].filter((chip) => !chip.label.startsWith("0 "));
  if (tasks.length > 0) {
    chips.push({ label: `${done}/${tasks.length} tasks done`, tone: "muted" });
  }

  return (
    <View style={styles.overview}>
      <Text style={styles.headline} accessibilityRole="header">
        {headline}
      </Text>
      {chips.length > 0 ? (
        <View style={styles.chips}>
          {chips.map((chip) => (
            <View key={chip.label} style={[styles.chip, { borderColor: toneColor(chip.tone, theme) }]}>
              <View style={[styles.chipDot, { backgroundColor: toneColor(chip.tone, theme) }]} />
              <Text style={styles.chipText}>{chip.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function AgentCard({ agent, styles, theme }: { agent: AgentProgress; styles: Styles; theme: Theme }) {
  const badge = agentBadge(agent);
  const color = toneColor(badge.tone, theme);
  const flagged = badge.tone === "warning" || badge.tone === "danger";
  return (
    <View style={[styles.card, flagged ? { borderColor: color } : null]}>
      <View style={styles.cardHeader}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.cardTitle} numberOfLines={1}>
          {agent.title ?? `${agent.provider} agent`}
        </Text>
        <Text style={[styles.badge, { color }]} numberOfLines={1}>
          {badge.label}
        </Text>
      </View>
      {agent.attention === "permission" ? (
        <NowBlock tone="warning" label="Waiting for you" styles={styles} theme={theme}>
          <Text style={styles.nowText}>A permission prompt is open in the agent's chat.</Text>
        </NowBlock>
      ) : agent.current ? (
        <CurrentBlock current={agent.current} stalled={agent.stalled} styles={styles} theme={theme} />
      ) : null}
      {agent.nudge ? <NudgeBar agent={agent} styles={styles} theme={theme} /> : null}
      {agent.tasks.length > 0 ? <TasksSection tasks={agent.tasks} styles={styles} theme={theme} /> : null}
      {agent.subagents.length > 0 ? (
        <View style={styles.section}>
          <SectionHeading title="Subagents" running={agent.subagents.filter((s) => s.status === "running").length} styles={styles} />
          {agent.subagents.map((subagent) => (
            <SubagentRow key={subagent.id} subagent={subagent} styles={styles} theme={theme} />
          ))}
        </View>
      ) : null}
      {agent.backgroundTasks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeading title="Background" running={agent.backgroundTasks.filter((t) => t.status === "running").length} styles={styles} />
          {agent.backgroundTasks.map((task) => (
            <BackgroundTaskRow key={task.id} task={task} styles={styles} theme={theme} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** What a running agent is doing: its open step and that command's output, or the model thinking. */
function CurrentBlock({
  current,
  stalled,
  styles,
  theme,
}: {
  current: CurrentActivity;
  stalled: boolean;
  styles: Styles;
  theme: Theme;
}) {
  const elapsed = current.since ? formatDuration(Date.now() - Date.parse(current.since)) : null;
  return (
    <NowBlock tone={stalled ? "warning" : "accent"} label={elapsed ? `Now · ${elapsed}` : "Now"} styles={styles} theme={theme}>
      <Text style={styles.nowText} numberOfLines={2}>
        {current.step ? stepLabel(current.step) : "Thinking about the next step…"}
      </Text>
      {current.output ? <OutputPreview output={current.output} lines={NOW_OUTPUT_LINES} styles={styles} theme={theme} /> : null}
      {stalled ? (
        <Text style={[styles.muted, { color: theme.colors.statusWarning }]}>
          Nothing has happened for {formatDuration(quietMs(current))}. It may be stuck: nudge it to check, or interrupt the step.
        </Text>
      ) : null}
    </NowBlock>
  );
}

function NowBlock({
  tone,
  label,
  children,
  styles,
  theme,
}: {
  tone: Tone;
  label: string;
  children: React.ReactNode;
  styles: Styles;
  theme: Theme;
}) {
  return (
    <View style={[styles.now, { borderLeftColor: toneColor(tone, theme) }]}>
      <Text style={[styles.nowLabel, { color: toneColor(tone, theme) }]}>{label.toUpperCase()}</Text>
      {children}
    </View>
  );
}

/**
 * Wakes the agent up to check its progress. Interrupt, only offered for a stalled running agent,
 * stops the stuck step first, so it asks to be confirmed.
 */
function NudgeBar({ agent, styles, theme }: { agent: AgentProgress; styles: Styles; theme: Theme }) {
  const send = useRpc(nudgeAgent);
  const [confirming, setConfirming] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const mutation = useMutation({
    mutationFn: (interrupt: boolean) => send({ agentId: agent.id, interrupt }),
    onSuccess: (result) => {
      setConfirming(false);
      if (result.sent) {
        setSentAt(Date.now());
      }
    },
  });
  const nudge = agent.nudge;
  if (!nudge) {
    return null;
  }
  const canInterrupt = agent.status === "running";
  const failure = mutation.isError ? String(mutation.error) : mutation.data && !mutation.data.sent ? mutation.data.reason : null;
  return (
    <View style={styles.nudge}>
      {nudge.reason === "missed-results" ? <Text style={styles.nudgeTitle}>Idle, with results it hasn't read</Text> : null}
      {nudge.reason === "open-tasks" ? <Text style={styles.nudgeTitle}>Idle with tasks still open</Text> : null}
      {nudge.details.slice(0, NUDGE_DETAIL_LINES).map((line) => (
        <Text key={line} style={styles.muted} numberOfLines={2}>
          • {line}
        </Text>
      ))}
      <View style={styles.buttonRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nudge the agent to check its progress"
          disabled={mutation.isPending}
          onPress={() => mutation.mutate(false)}
          style={[styles.button, mutation.isPending ? styles.buttonDisabled : null]}
        >
          <Text style={styles.buttonText}>Nudge</Text>
        </Pressable>
        {canInterrupt && !confirming ? (
          <Pressable accessibilityRole="button" onPress={() => setConfirming(true)} style={styles.linkButton}>
            <Text style={styles.linkText}>Interrupt…</Text>
          </Pressable>
        ) : null}
        {canInterrupt && confirming ? (
          <>
            <Text style={styles.muted}>Stop the current step and nudge?</Text>
            <Pressable
              accessibilityRole="button"
              disabled={mutation.isPending}
              onPress={() => mutation.mutate(true)}
              style={[styles.button, { backgroundColor: theme.colors.statusDanger }]}
            >
              <Text style={styles.buttonText}>Interrupt</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirming(false)} style={styles.linkButton}>
              <Text style={styles.linkText}>Cancel</Text>
            </Pressable>
          </>
        ) : null}
        <View style={styles.spacer} />
        {sentAt !== null && !mutation.isPending ? (
          <Text style={styles.muted}>Nudged {formatDuration(Date.now() - sentAt)} ago</Text>
        ) : null}
      </View>
      {failure ? <Text style={styles.error}>Could not nudge: {failure}</Text> : null}
    </View>
  );
}

/** Open tasks first; finished ones fold away so what is left stays in view. */
function TasksSection({ tasks, styles, theme }: { tasks: ProgressTask[]; styles: Styles; theme: Theme }) {
  const [showDone, setShowDone] = useState(false);
  const done = tasks.filter((task) => task.status === "completed");
  const open = tasks.filter((task) => task.status !== "completed");
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Tasks</Text>
        <Text style={styles.muted}>
          {done.length}/{tasks.length}
        </Text>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.round((done.length / tasks.length) * 100)}%`, backgroundColor: theme.colors.statusSuccess },
            ]}
          />
        </View>
      </View>
      {open.map((task, index) => (
        <TaskRow key={`${index}-${task.text}`} task={task} styles={styles} />
      ))}
      {done.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showDone }}
          onPress={() => setShowDone((value) => !value)}
          style={styles.taskRow}
        >
          <Text style={styles.markDone}>✓</Text>
          <Text style={styles.taskMuted}>
            {open.length === 0 ? `All ${done.length} done` : `${done.length} done`} {showDone ? "▾" : "▸"}
          </Text>
        </Pressable>
      ) : null}
      {showDone ? done.map((task, index) => <TaskRow key={`done-${index}-${task.text}`} task={task} styles={styles} />) : null}
    </View>
  );
}

function SectionHeading({ title, running, styles }: { title: string; running: number; styles: Styles }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.muted}>{running > 0 ? `${running} running` : ""}</Text>
    </View>
  );
}

function SubagentRow({ subagent, styles, theme }: { subagent: SubagentProgress; styles: Styles; theme: Theme }) {
  const [expanded, setExpanded] = useState(false);
  const isRunning = subagent.status === "running";
  const title = [subagent.type, subagent.description].filter(Boolean).join(" · ") || "Subagent";
  const quiet = isRunning ? quietLabel(subagent.lastActivityAt, subagent.current?.output ?? null) : null;
  const meta = [
    subagent.stalled ? "stalled" : subagent.status,
    subagent.steps !== null ? countLabel(subagent.steps, "step") : null,
    durationLabel(subagent.startedAt, isRunning ? null : subagent.lastActivityAt),
  ]
    .filter(Boolean)
    .join(" · ");
  const canExpand = subagent.recentSteps.length > 0;
  const color = subagent.stalled ? theme.colors.statusWarning : toneColor(statusTone(subagent.status), theme);
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${meta}${canExpand ? `, ${expanded ? "hide" : "show"} steps` : ""}`}
        accessibilityState={{ expanded }}
        disabled={!canExpand}
        onPress={() => setExpanded((value) => !value)}
        style={styles.taskRow}
      >
        <View style={[styles.dot, styles.rowDot, { backgroundColor: color }]} />
        <View style={styles.rowText}>
          <Text style={isRunning ? styles.task : styles.taskMuted} numberOfLines={2}>
            {subagent.nested ? "↳ " : ""}
            {title}
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {meta}
            {quiet ? <Text style={subagent.stalled ? { color: theme.colors.statusWarning } : null}> · {quiet}</Text> : null}
          </Text>
          {subagent.current ? (
            <Text style={styles.current} numberOfLines={1}>
              {subagent.current.step ? stepLabel(subagent.current.step) : "Thinking about the next step…"}
            </Text>
          ) : null}
          {subagent.current?.output ? (
            <OutputPreview output={subagent.current.output} lines={1} styles={styles} theme={theme} />
          ) : null}
          {subagent.stalled ? (
            <Text style={[styles.muted, { color: theme.colors.statusWarning }]}>Nudge the agent to check on it.</Text>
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
  const quietMsValue = isRunning && task.kind === "shell" ? sinceMs(task.lastOutputAt ?? task.startedAt) : 0;
  const quiet = quietMsValue > QUIET_SHOWN_AFTER_MS ? `no output for ${formatDuration(quietMsValue)}` : null;
  const meta = [
    task.kind === "monitor" ? "monitor" : "shell",
    backgroundStatus(task),
    durationLabel(task.startedAt, isRunning ? null : (task.endedAt ?? task.lastOutputAt)),
    task.startedBy ? `by ${task.startedBy}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const canExpand = task.command !== null || task.outputTail.length > 0 || task.latestEvent !== null;
  const quietColor = quietMsValue >= STALL_AFTER_MS ? theme.colors.statusWarning : undefined;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${meta}${canExpand ? `, ${expanded ? "hide" : "show"} output` : ""}`}
        accessibilityState={{ expanded }}
        disabled={!canExpand}
        onPress={() => setExpanded((value) => !value)}
        style={styles.taskRow}
      >
        <View style={[styles.dot, styles.rowDot, { backgroundColor: toneColor(statusTone(task.status), theme) }]} />
        <View style={styles.rowText}>
          <Text style={isRunning ? styles.task : styles.taskMuted} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {meta}
            {quiet ? <Text style={quietColor ? { color: quietColor } : null}> · {quiet}</Text> : null}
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

/** The last lines of a running foreground command, with its build summary when it is xcodebuild. */
function OutputPreview({ output, lines, styles, theme }: { output: CommandOutput; lines: number; styles: Styles; theme: Theme }) {
  const tail = output.outputTail.slice(-lines);
  if (!output.build && tail.length === 0) {
    return null;
  }
  return (
    <View style={styles.previewGap}>
      {output.build ? <BuildLine build={output.build} styles={styles} theme={theme} /> : null}
      {tail.length > 0 ? (
        <View {...CODE_SURFACE} style={styles.output}>
          {tail.map((line, index) => (
            <Text key={`${index}-${line}`} {...CODE_SURFACE} style={[styles.stepText, styles.code]} numberOfLines={1}>
              {line}
            </Text>
          ))}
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
    build.result ?? build.currentStep,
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
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Plans</Text>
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

function hasDetail(agent: AgentProgress): boolean {
  return agent.tasks.length > 0 || agent.subagents.length > 0 || agent.backgroundTasks.length > 0;
}

/** Cards are ordered by what needs you first. */
function urgency(agent: AgentProgress): number {
  if (agent.stalled) return 0;
  if (agent.attention === "permission") return 1;
  if (agent.status === "error") return 2;
  if (agent.nudge?.reason === "missed-results") return 3;
  if (agent.status === "running" || agent.status === "initializing") return 4;
  if (agent.status === "idle") return 5;
  return 6;
}

function agentBadge(agent: AgentProgress): { label: string; tone: Tone } {
  if (agent.stalled) {
    return { label: `Stalled · quiet ${formatDuration(sinceMs(agent.lastActivityAt))}`, tone: "warning" };
  }
  if (agent.attention === "permission") {
    return { label: "Needs permission", tone: "warning" };
  }
  switch (agent.status) {
    case "running":
      return { label: "Working", tone: "accent" };
    case "initializing":
      return { label: "Starting", tone: "accent" };
    case "error":
      return { label: "Error", tone: "danger" };
    case "closed":
      return { label: "Closed", tone: "muted" };
    default: {
      const active = agent.lastActivityAt ? ` · active ${formatDuration(sinceMs(agent.lastActivityAt))} ago` : "";
      if (agent.nudge?.reason === "missed-results") {
        return { label: `Results waiting${active}`, tone: "warning" };
      }
      const open = agent.tasks.filter((task) => task.status !== "completed").length;
      return open > 0 && agent.nudge?.reason === "open-tasks"
        ? { label: `Idle · ${countLabel(open, "task")} open${active}`, tone: "muted" }
        : { label: `Idle${active}`, tone: "success" };
    }
  }
}

function statusTone(status: SubagentProgress["status"]): Tone {
  switch (status) {
    case "running":
      return "accent";
    case "completed":
      return "success";
    case "failed":
      return "danger";
    default:
      return "muted";
  }
}

function toneColor(tone: Tone, theme: Theme): string {
  const { colors } = theme;
  switch (tone) {
    case "accent":
      return colors.accent;
    case "warning":
      return colors.statusWarning;
    case "danger":
      return colors.statusDanger;
    case "success":
      return colors.statusSuccess;
    default:
      return colors.foregroundMuted;
  }
}

/** A command that ended without finishing was stopped: killed, ended with its session, or gone quiet. */
function backgroundStatus(task: BackgroundTask): string {
  const status = task.status === "canceled" ? "stopped" : task.status;
  return task.exitCode !== null && task.exitCode !== 0 ? `${status}, exit ${task.exitCode}` : status;
}

/** How long since the step or its output last moved, for the stalled warning. */
function quietMs(current: CurrentActivity): number {
  return Math.min(sinceMs(current.since), current.output?.lastOutputAt ? sinceMs(current.output.lastOutputAt) : Infinity);
}

/** How long a running subagent has gone without a step or command output, once that is worth noting. */
function quietLabel(lastActivityAt: string | null, output: CommandOutput | null): string | null {
  const quiet = Math.min(sinceMs(lastActivityAt), output?.lastOutputAt ? sinceMs(output.lastOutputAt) : Infinity);
  return quiet > QUIET_SHOWN_AFTER_MS ? `quiet ${formatDuration(quiet)}` : null;
}

/** Elapsed time from `start` to `end`, or to now while still running. */
function durationLabel(start: string | null, end: string | null): string | null {
  const startMs = start ? Date.parse(start) : NaN;
  if (Number.isNaN(startMs)) {
    return null;
  }
  const endMs = end ? Date.parse(end) : Date.now();
  return Number.isNaN(endMs) ? null : formatDuration(endMs - startMs);
}

function sinceMs(at: string | null): number {
  const ms = at ? Date.parse(at) : NaN;
  return Number.isNaN(ms) ? 0 : Date.now() - ms;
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

function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ${seconds % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function countLabel(count: number, noun: string): string {
  return `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;
}

type Styles = ReturnType<typeof makeStyles>;

function makeStyles(theme: Theme, compact: boolean) {
  const { colors } = theme;
  return {
    scroll: { flex: 1, backgroundColor: colors.surface0 },
    screen: { padding: compact ? 16 : 24, gap: compact ? 12 : 16, backgroundColor: colors.surface0 },
    overview: { gap: 8 },
    headline: { color: colors.foreground, fontSize: compact ? 17 : 19, fontWeight: "600" as const },
    chips: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 6 },
    chip: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 6,
      paddingVertical: 3,
      paddingHorizontal: 10,
      borderRadius: 12,
      borderWidth: 1,
    },
    chipDot: { width: 6, height: 6, borderRadius: 3 },
    chipText: { color: colors.foreground, fontSize: 12 },
    card: {
      gap: 10,
      padding: compact ? 12 : 16,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
    },
    cardHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
    cardTitle: { flex: 1, color: colors.foreground, fontSize: 15, fontWeight: "600" as const },
    badge: { fontSize: 12, fontWeight: "600" as const, maxWidth: compact ? 160 : 260 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    now: {
      gap: 4,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderLeftWidth: 3,
      borderRadius: 6,
      backgroundColor: colors.surface2,
    },
    nowLabel: { fontSize: 11, fontWeight: "700" as const, letterSpacing: 0.5 },
    nowText: { color: colors.foreground, fontSize: 14 },
    nudge: { gap: 6 },
    nudgeTitle: { color: colors.foreground, fontSize: 13, fontWeight: "600" as const },
    buttonRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, gap: 8 },
    button: {
      justifyContent: "center" as const,
      alignItems: "center" as const,
      paddingVertical: 6,
      paddingHorizontal: 14,
      borderRadius: 6,
      backgroundColor: colors.accent,
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: colors.accentForeground, fontSize: 13, fontWeight: "600" as const },
    linkButton: { paddingVertical: 6, paddingHorizontal: 4 },
    linkText: { color: colors.foregroundMuted, fontSize: 13, textDecorationLine: "underline" as const },
    spacer: { flex: 1 },
    section: { gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
    sectionHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
    sectionTitle: { color: colors.foregroundMuted, fontSize: 12, fontWeight: "600" as const },
    progressTrack: { flex: 1, height: 4, borderRadius: 2, overflow: "hidden" as const, backgroundColor: colors.surface2 },
    progressFill: { height: 4, borderRadius: 2 },
    row: { gap: 4 },
    rowDot: { marginTop: 5 },
    rowText: { flex: 1, gap: 2 },
    taskRow: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 8 },
    task: { flex: 1, color: colors.foreground, fontSize: 14 },
    taskMuted: { flex: 1, color: colors.foregroundMuted, fontSize: 14 },
    current: { color: colors.accent, fontSize: 13 },
    indented: { marginLeft: 16, gap: 4 },
    previewGap: { gap: 4 },
    stepRow: { flexDirection: "row" as const, gap: 8 },
    stepTime: { color: colors.foregroundMuted, fontSize: 12, minWidth: compact ? 56 : 64 },
    stepText: { flex: 1, color: colors.foreground, fontSize: 13 },
    code: { fontFamily: MONO_FONT, fontSize: 12 },
    output: { gap: 2, padding: 8, borderRadius: 6, backgroundColor: colors.surface0 },
    taskDone: { flex: 1, color: colors.foregroundMuted, fontSize: 14, textDecorationLine: "line-through" as const },
    markDone: { color: colors.statusSuccess, fontSize: 14 },
    markActive: { color: colors.accent, fontSize: 14 },
    muted: { color: colors.foregroundMuted, fontSize: 13 },
    error: { color: colors.statusDanger, fontSize: 14 },
  };
}
