import { type PluginWorkspacePanelProps, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { type ReactNode, useMemo, useState } from "react";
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
const NUDGE_DETAIL_LINES = 3;
/** Background builds and test runs shown with their time left in the summary. */
const LONG_TASKS_SHOWN = 2;
/** Marks output text as code, so Paseo keeps a custom interface font off it; see the Changes panel. */
const CODE_SURFACE = { dataSet: { pmono: "" } } as object;
const MONO_FONT = Platform.select({ ios: "Menlo", android: "monospace", default: DEFAULT_MONO_FONT_STACK });

type Theme = PluginWorkspacePanelProps["theme"];
type Tone = "accent" | "warning" | "danger" | "success" | "muted";
/** An emoji with the words a screen reader says for it, and the colour of what it marks. */
interface Status {
  icon: string;
  label: string;
  tone: Tone;
  /** A shorter word for the icon's tip, when the label is long. */
  tip?: string;
}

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
          Agents in this workspace appear here with what they are doing now, their tasks, subagents and background commands.
        </Text>
      ) : (
        visible.map((agent) => <AgentCard key={agent.id} agent={agent} styles={styles} theme={theme} />)
      )}
      <PlansSection plans={plans} styles={styles} />
      <LegendSection styles={styles} />
    </ScrollView>
  );
}

/** A headline that leads with what needs you, then a row of icon counts. */
function Overview({ agents, styles, theme }: { agents: AgentProgress[]; styles: Styles; theme: Theme }) {
  const stalled = agents.filter((agent) => agent.stalled).length;
  const permission = agents.filter((agent) => agent.attention === "permission").length;
  const missed = agents.filter((agent) => agent.nudge?.reason === "missed-results").length;
  const working = agents.filter((agent) => agent.status === "running").length;
  const subagents = agents.flatMap((agent) => agent.subagents).filter((subagent) => subagent.status === "running").length;
  const background = agents
    .flatMap((agent) => agent.backgroundTasks)
    .filter((task) => task.status === "running")
    .reduce((sum, task) => sum + task.count, 0);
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
  const chips: { icon: string; tip: string; value: string; label: string; tone: Tone; show: boolean }[] = [
    { icon: "⚠️", tip: "Stalled", value: String(stalled), label: `${stalled} stalled`, tone: "warning", show: stalled > 0 },
    { icon: "🔐", tip: "Needs permission", value: String(permission), label: `${permission} waiting on permission`, tone: "warning", show: permission > 0 },
    { icon: "📬", tip: "Unread results", value: String(missed), label: `${missed} with unread results`, tone: "warning", show: missed > 0 },
    { icon: "⚡", tip: "Working", value: String(working), label: `${working} working`, tone: "accent", show: working > 0 },
    { icon: "🤖", tip: "Subagents", value: String(subagents), label: `${countLabel(subagents, "subagent")} running`, tone: "muted", show: subagents > 0 },
    { icon: "⏳", tip: "Background", value: String(background), label: `${countLabel(background, "background command")} running`, tone: "muted", show: background > 0 },
    { icon: "✅", tip: "Tasks done", value: `${done}/${tasks.length}`, label: `${done} of ${countLabel(tasks.length, "task")} done`, tone: "muted", show: tasks.length > 0 },
  ];

  return (
    <View style={styles.overview}>
      <Text style={styles.headline} accessibilityRole="header">
        {headline}
      </Text>
      <View style={styles.chips}>
        {chips
          .filter((chip) => chip.show)
          .map((chip) => (
            <View
              key={chip.icon}
              accessible
              accessibilityLabel={chip.label}
              style={[styles.chip, chip.tone === "muted" ? null : { borderColor: toneColor(chip.tone, theme) }]}
            >
              <Glyph icon={chip.icon} label={chip.tip} style={styles.chipIcon} />
              <Text style={styles.chipText}>{chip.value}</Text>
            </View>
          ))}
      </View>
    </View>
  );
}

/** An emoji with the word a screen reader says for it; the legend at the bottom explains them all. */
function Glyph({ icon, label, style }: { icon: string; label: string; style?: object }) {
  return (
    <Text style={style} accessibilityLabel={label}>
      {icon}
    </Text>
  );
}

/** Marks a row that opens and closes; the whole row is what you press. */
function Chevron({ open, styles }: { open: boolean; styles: Styles }) {
  return (
    <View style={styles.chevron}>
      <Text style={styles.chevronText}>{open ? "▴" : "▾"}</Text>
    </View>
  );
}

/** A row that opens and closes the content under it when pressed anywhere along it. */
function ToggleRow({
  open,
  label,
  onToggle,
  style,
  children,
  styles,
}: {
  open: boolean;
  label: string;
  onToggle: () => void;
  style: object;
  children: ReactNode;
  styles: Styles;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
      style={({ pressed }) => [style, styles.toggleRow, pressed ? styles.toggleRowPressed : null]}
    >
      {children}
    </Pressable>
  );
}

function AgentCard({ agent, styles, theme }: { agent: AgentProgress; styles: Styles; theme: Theme }) {
  const status = agentStatus(agent);
  const flagged = status.tone === "warning" || status.tone === "danger";
  // Kept on the card, not the nudge bar, so the result still shows once the agent stops being flagged.
  const send = useRpc(nudgeAgent);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const nudge = useMutation({
    mutationFn: (interrupt: boolean) => send({ agentId: agent.id, interrupt, nudge: agent.nudge }),
    onSuccess: (result) => setSentAt(result.sent ? Date.now() : null),
  });
  const failure = nudge.isError ? String(nudge.error) : nudge.data && !nudge.data.sent ? nudge.data.reason : null;
  const time = statusTime(agent);
  const [open, setOpen] = useState(false);
  const expandable = hasOutput(agent) || hasDetail(agent);
  return (
    <View style={[styles.card, flagged ? { borderColor: toneColor(status.tone, theme) } : null]}>
      <CardHeader
        expandable={expandable}
        open={open}
        label={`${agent.title ?? "Agent"}, ${status.label}. ${open ? "Hide" : "Show"} tasks, subagents and commands`}
        onToggle={() => setOpen((value) => !value)}
        styles={styles}
      >
        <Glyph icon={status.icon} label={status.tip ?? status.label} style={styles.statusIcon} />
        <Text style={styles.cardTitle} numberOfLines={1}>
          {agent.title ?? `${agent.provider} agent`}
        </Text>
        {agent.model ? <ModelPill model={agent.model} styles={styles} /> : null}
        {time ? <Text style={[styles.time, { color: toneColor(status.tone, theme) }]}>{time}</Text> : null}
        {expandable ? <Chevron open={open} styles={styles} /> : null}
      </CardHeader>
      <Summary agent={agent} styles={styles} theme={theme} />
      {agent.nudge ? (
        <NudgeBar
          agent={agent}
          pending={nudge.isPending}
          onNudge={(interrupt) => nudge.mutate(interrupt)}
          styles={styles}
          theme={theme}
        />
      ) : null}
      {nudge.isPending ? <Text style={styles.muted}>👋 Sending…</Text> : null}
      {!nudge.isPending && failure ? <Text style={styles.error}>❌ Nudge failed: {failure}</Text> : null}
      {!nudge.isPending && !failure && sentAt !== null ? (
        <Text style={styles.muted}>👋 Nudged {formatDuration(Date.now() - sentAt)} ago</Text>
      ) : null}
      {open ? <Details agent={agent} styles={styles} theme={theme} /> : null}
    </View>
  );
}

/**
 * What the agent is doing, in a few lines: the task it is on, what it last said it is doing, the
 * step it is waiting on, and one line for everything else it has going.
 */
function Summary({ agent, styles, theme }: { agent: AgentProgress; styles: Styles; theme: Theme }) {
  const activeTask = agent.tasks.find((task) => task.status === "in_progress");
  const activity = activityParts(agent);
  const longTasks = agent.backgroundTasks
    .filter((task) => task.status === "running" && task.typicalMs !== null)
    .slice(0, LONG_TASKS_SHOWN);
  return (
    <View style={styles.summary}>
      {activeTask ? (
        <IconLine icon="🎯" label="Current task" styles={styles}>
          <Text style={styles.summaryTask} numberOfLines={2}>
            {activeTask.activeText ?? activeTask.text}
          </Text>
        </IconLine>
      ) : null}
      {agent.narration ? (
        <IconLine icon="💬" label="Latest message" styles={styles}>
          <Text style={activeTask ? styles.muted : styles.summaryTask} numberOfLines={2}>
            {agent.narration}
          </Text>
        </IconLine>
      ) : null}
      {agent.attention === "permission" ? (
        <IconLine icon="🔐" label="Needs permission" styles={styles}>
          <Text style={styles.nowText}>Waiting for your answer to a permission prompt</Text>
        </IconLine>
      ) : agent.current ? (
        <CurrentLine current={agent.current} stalled={agent.stalled} styles={styles} theme={theme} />
      ) : null}
      {longTasks.map((task) => (
        <LongTaskLine key={task.id} task={task} styles={styles} theme={theme} />
      ))}
      {activity.length > 0 ? (
        <View style={styles.statRow}>
          {activity.map((part) => (
            <View key={part.label} style={styles.stat} accessible accessibilityLabel={part.label}>
              <Glyph icon={part.icon} label={part.tip} style={styles.statIcon} />
              <Text style={[styles.muted, part.warning ? { color: theme.colors.statusWarning } : null]} numberOfLines={1}>
                {part.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A build or test run in the background, with how long it has left going by its earlier runs. */
function LongTaskLine({ task, styles, theme }: { task: BackgroundTask; styles: Styles; theme: Theme }) {
  const elapsedMs = sinceMs(task.startedAt);
  const left = task.typicalMs !== null ? timeLeft(elapsedMs, task.typicalMs) : null;
  const title = task.description ?? task.command ?? "Background command";
  return (
    <IconLine icon={task.build?.tests || /test/i.test(title) ? "🧪" : "🔨"} label={task.build?.tests || /test/i.test(title) ? "Tests" : "Building"} styles={styles}>
      <View style={styles.nowHeader}>
        <Text style={styles.nowText} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.muted, left?.over ? { color: theme.colors.statusWarning } : null]}>
          ⏱ {formatDuration(elapsedMs)}
          {left ? ` · ${left.text}` : ""}
        </Text>
      </View>
      {left ? <TimeBar fraction={left.fraction} over={left.over} styles={styles} theme={theme} /> : null}
    </IconLine>
  );
}

/** How far a run is through its usual time; it stays full, in the warning colour, once it runs over. */
function TimeBar({ fraction, over, styles, theme }: { fraction: number; over: boolean; styles: Styles; theme: Theme }) {
  return (
    <View style={[styles.progressTrack, styles.timeTrack]}>
      <View
        style={[
          styles.progressFill,
          {
            width: `${Math.round(Math.min(1, fraction) * 100)}%`,
            backgroundColor: over ? theme.colors.statusWarning : theme.colors.accent,
          },
        ]}
      />
    </View>
  );
}

/** One short piece per kind of work: subagents by name, background commands and tasks by count. */
function activityParts(agent: AgentProgress): { icon: string; tip: string; text: string; label: string; warning: boolean }[] {
  const parts: { icon: string; tip: string; text: string; label: string; warning: boolean }[] = [];
  const running = agent.subagents.filter((subagent) => subagent.status === "running");
  const stalled = running.filter((subagent) => subagent.stalled).length;
  if (running.length > 0) {
    const names = running.map((subagent) => subagent.description ?? subagent.type ?? "Subagent");
    const shown = names.slice(0, 2).join(", ") + (names.length > 2 ? ` +${names.length - 2}` : "");
    parts.push({
      icon: "🤖",
      tip: "Subagents",
      text: `${running.length}: ${shown}${stalled > 0 ? ` (⚠️ ${stalled})` : ""}`,
      label: `${countLabel(running.length, "subagent")} working: ${names.join(", ")}${stalled > 0 ? `, ${stalled} quiet` : ""}`,
      warning: stalled > 0,
    });
  }
  const commands = agent.backgroundTasks.filter((task) => task.status === "running").reduce((sum, task) => sum + task.count, 0);
  const failed = agent.backgroundTasks.filter((task) => task.status === "failed").length;
  if (commands > 0) {
    parts.push({ icon: "⏳", tip: "Background", text: String(commands), label: `${countLabel(commands, "background command")} running`, warning: false });
  }
  if (failed > 0) {
    parts.push({ icon: "❌", tip: "Failed", text: String(failed), label: `${countLabel(failed, "background command")} failed`, warning: true });
  }
  if (agent.tasks.length > 0) {
    const done = agent.tasks.filter((task) => task.status === "completed").length;
    parts.push({ icon: "📋", tip: "Tasks done", text: `${done}/${agent.tasks.length}`, label: `${done} of ${countLabel(agent.tasks.length, "task")} done`, warning: false });
  }
  return parts;
}

/** A card's header, which opens and closes its details when it has any. */
function CardHeader({
  expandable,
  open,
  label,
  onToggle,
  children,
  styles,
}: {
  expandable: boolean;
  open: boolean;
  label: string;
  onToggle: () => void;
  children: ReactNode;
  styles: Styles;
}) {
  return expandable ? (
    <ToggleRow open={open} label={label} onToggle={onToggle} style={styles.cardHeader} styles={styles}>
      {children}
    </ToggleRow>
  ) : (
    <View style={styles.cardHeader}>{children}</View>
  );
}

/** The full lists and live output, opened from the card's header so the summary stays readable. */
function Details({ agent, styles, theme }: { agent: AgentProgress; styles: Styles; theme: Theme }) {
  const output = agent.current?.output ?? null;
  return (
    <>
      {output && hasOutput(agent) ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Glyph icon="🐚" label="Output" style={styles.sectionIcon} />
            <Text style={styles.sectionTitle}>Output</Text>
          </View>
          <OutputPreview output={output} lines={NOW_OUTPUT_LINES} styles={styles} theme={theme} />
        </View>
      ) : null}
      {agent.tasks.length > 0 ? <TasksSection tasks={agent.tasks} styles={styles} theme={theme} /> : null}
      {agent.subagents.length > 0 ? <SubagentsSection subagents={agent.subagents} styles={styles} theme={theme} /> : null}
      {agent.backgroundTasks.length > 0 ? <BackgroundSection tasks={agent.backgroundTasks} styles={styles} theme={theme} /> : null}
    </>
  );
}

/** A running command's live output is worth opening the card for. */
function hasOutput(agent: AgentProgress): boolean {
  const output = agent.current?.output;
  return output !== undefined && output !== null && (output.build !== null || output.outputTail.length > 0);
}

function ModelPill({ model, styles }: { model: string; styles: Styles }) {
  return (
    <View style={styles.pill} accessible accessibilityLabel={`Model ${model}`}>
      <Text style={styles.pillText} numberOfLines={1}>
        {modelLabel(model)}
      </Text>
    </View>
  );
}

function IconLine({ icon, label, children, styles }: { icon: string; label: string; children: ReactNode; styles: Styles }) {
  return (
    <View style={styles.iconLine}>
      <Glyph icon={icon} label={label} style={styles.lineIcon} />
      <View style={styles.rowText}>{children}</View>
    </View>
  );
}

/** What a running agent is doing: its open step and that command's output, or the model thinking. */
function CurrentLine({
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
  const elapsedMs = current.since ? sinceMs(current.since) : null;
  const left = elapsedMs !== null && current.typicalMs !== null ? timeLeft(elapsedMs, current.typicalMs) : null;
  return (
    <View style={[styles.now, { borderLeftColor: toneColor(stalled ? "warning" : "accent", theme) }]}>
      <IconLine icon={current.step ? toolIcon(current.step.tool) : "💭"} label={current.step ? current.step.tool : "Thinking"} styles={styles}>
        <View style={styles.nowHeader}>
          <Text style={styles.nowText} numberOfLines={1}>
            {current.step ? stepLabel(current.step) : "Thinking…"}
          </Text>
          {elapsedMs !== null ? (
            <Text style={[styles.muted, left?.over ? { color: theme.colors.statusWarning } : null]}>
              ⏱ {formatDuration(elapsedMs)}
              {left ? ` · ${left.text}` : ""}
            </Text>
          ) : null}
        </View>
        {left ? <TimeBar fraction={left.fraction} over={left.over} styles={styles} theme={theme} /> : null}
        {current.output?.build ? <BuildLine build={current.output.build} styles={styles} theme={theme} /> : null}
        {stalled ? (
          <Text style={[styles.muted, { color: theme.colors.statusWarning }]}>
            No sign of life for {formatDuration(quietMs(current))}
          </Text>
        ) : null}
      </IconLine>
    </View>
  );
}

/**
 * Wakes the agent up to check its progress. Interrupt, only offered for a running agent, stops the
 * current step first, so it asks to be confirmed.
 */
function NudgeBar({
  agent,
  pending,
  onNudge,
  styles,
  theme,
}: {
  agent: AgentProgress;
  pending: boolean;
  onNudge: (interrupt: boolean) => void;
  styles: Styles;
  theme: Theme;
}) {
  const [confirming, setConfirming] = useState(false);
  const nudge = agent.nudge;
  if (!nudge) {
    return null;
  }
  const canInterrupt = agent.status === "running";
  // The stalled step is already in the Now line, so it isn't repeated here.
  const details = (agent.current ? nudge.details.slice(1) : nudge.details).slice(0, NUDGE_DETAIL_LINES);
  return (
    <View style={styles.nudge}>
      {details.map((line) => (
        <Text key={line} style={styles.muted} numberOfLines={2}>
          • {line}
        </Text>
      ))}
      <View style={styles.buttonRow}>
        {confirming ? (
          <>
            <Text style={styles.muted}>Stop the current step?</Text>
            <Pressable
              accessibilityRole="button"
              disabled={pending}
              onPress={() => {
                setConfirming(false);
                onNudge(true);
              }}
              style={[styles.button, { backgroundColor: theme.colors.statusDanger }]}
            >
              <Text style={styles.buttonText}>✋ Interrupt</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirming(false)} style={styles.linkButton}>
              <Text style={styles.linkText}>Cancel</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Nudge the agent to check its progress"
              disabled={pending}
              onPress={() => onNudge(false)}
              style={[styles.button, pending ? styles.buttonDisabled : null]}
            >
              <Text style={styles.buttonText}>👋 Nudge</Text>
            </Pressable>
            {canInterrupt ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Interrupt the current step and nudge"
                onPress={() => setConfirming(true)}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryText}>✋ Interrupt…</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

/** Open tasks first; finished ones open from the pill in the heading, so what is left stays in view. */
function TasksSection({ tasks, styles, theme }: { tasks: ProgressTask[]; styles: Styles; theme: Theme }) {
  const [showDone, setShowDone] = useState(false);
  const done = tasks.filter((task) => task.status === "completed");
  const open = tasks.filter((task) => task.status !== "completed");
  return (
    <View style={styles.section}>
      <SectionHeading
        icon="📋"
        title="Tasks"
        label={`Tasks, ${done.length} of ${tasks.length} done`}
        done={done.length}
        showDone={showDone}
        onToggleDone={() => setShowDone((value) => !value)}
        styles={styles}
      >
        <Text style={styles.sectionCount}>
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
      </SectionHeading>
      {open.map((task, index) => (
        <TaskRow key={`${index}-${task.text}`} task={task} styles={styles} />
      ))}
      {showDone ? done.map((task, index) => <TaskRow key={`done-${index}-${task.text}`} task={task} styles={styles} />) : null}
    </View>
  );
}

function SubagentsSection({ subagents, styles, theme }: { subagents: SubagentProgress[]; styles: Styles; theme: Theme }) {
  const [showDone, setShowDone] = useState(false);
  const running = subagents.filter((subagent) => subagent.status === "running");
  const finished = subagents.filter((subagent) => subagent.status !== "running");
  return (
    <View style={styles.section}>
      <SectionHeading
        icon="🤖"
        title="Subagents"
        label={`Subagents, ${running.length} running, ${finished.length} finished`}
        done={finished.length}
        showDone={showDone}
        onToggleDone={() => setShowDone((value) => !value)}
        styles={styles}
      >
        <Text style={styles.sectionTitle}>Subagents</Text>
        {running.length > 0 ? <Text style={styles.sectionCount}>⚡ {running.length}</Text> : null}
      </SectionHeading>
      {running.map((subagent) => (
        <SubagentRow key={subagent.id} subagent={subagent} styles={styles} theme={theme} />
      ))}
      {showDone ? finished.map((subagent) => <SubagentRow key={subagent.id} subagent={subagent} styles={styles} theme={theme} />) : null}
    </View>
  );
}

function BackgroundSection({ tasks, styles, theme }: { tasks: BackgroundTask[]; styles: Styles; theme: Theme }) {
  const [showDone, setShowDone] = useState(false);
  const running = tasks.filter((task) => task.status === "running");
  const finished = tasks.filter((task) => task.status !== "running");
  const runningCount = running.reduce((sum, task) => sum + task.count, 0);
  return (
    <View style={styles.section}>
      <SectionHeading
        icon="⏳"
        title="Background"
        label={`Background commands, ${runningCount} running, ${finished.length} finished`}
        done={finished.length}
        showDone={showDone}
        onToggleDone={() => setShowDone((value) => !value)}
        styles={styles}
      >
        <Text style={styles.sectionTitle}>Background</Text>
        {runningCount > 0 ? <Text style={styles.sectionCount}>⚡ {runningCount}</Text> : null}
      </SectionHeading>
      {running.map((task) => (
        <BackgroundTaskRow key={task.id} task={task} styles={styles} theme={theme} />
      ))}
      {showDone ? finished.map((task) => <BackgroundTaskRow key={task.id} task={task} styles={styles} theme={theme} />) : null}
    </View>
  );
}

/** A section's icon and summary, with a pill at the right that shows or hides its finished items. */
function SectionHeading({
  icon,
  title,
  label,
  done,
  showDone,
  onToggleDone,
  children,
  styles,
}: {
  icon: string;
  title: string;
  label: string;
  done: number;
  showDone: boolean;
  onToggleDone: () => void;
  children: ReactNode;
  styles: Styles;
}) {
  const summary = (
    <View style={styles.sectionSummary} accessible={done === 0} accessibilityLabel={label}>
      <Glyph icon={icon} label={title} style={styles.sectionIcon} />
      {children}
    </View>
  );
  if (done === 0) {
    return <View style={styles.sectionHeader}>{summary}</View>;
  }
  return (
    <ToggleRow
      open={showDone}
      label={`${label}. ${showDone ? "Hide" : "Show"} ${done} finished`}
      onToggle={onToggleDone}
      style={styles.sectionHeader}
      styles={styles}
    >
      {summary}
      <View style={[styles.donePill, showDone ? styles.donePillOpen : null]}>
        <Text style={styles.donePillText}>
          ✓ {done} done {showDone ? "▴" : "▾"}
        </Text>
      </View>
    </ToggleRow>
  );
}

function SubagentRow({ subagent, styles, theme }: { subagent: SubagentProgress; styles: Styles; theme: Theme }) {
  const [expanded, setExpanded] = useState(false);
  const isRunning = subagent.status === "running";
  const status = subagentStatus(subagent);
  const title = [subagent.type, subagent.description].filter(Boolean).join(" · ") || "Subagent";
  const quiet = isRunning ? quietLabel(subagent.lastActivityAt, subagent.current?.output ?? null) : null;
  const meta = [
    subagent.model ? modelLabel(subagent.model) : null,
    subagent.steps !== null ? `${subagent.steps} steps` : null,
    isRunning ? durationLabel(subagent.startedAt, null) : finishedLabel(subagent.startedAt, subagent.endedAt),
  ]
    .filter(Boolean)
    .join(" · ");
  const canExpand = subagent.recentSteps.length > 0 || subagent.result !== null || subagent.current?.output != null;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${status.label}, ${meta}${canExpand ? `, ${expanded ? "hide" : "show"} details` : ""}`}
        accessibilityState={{ expanded }}
        disabled={!canExpand}
        onPress={() => setExpanded((value) => !value)}
        style={styles.taskRow}
      >
        <Glyph icon={status.icon} label={status.tip ?? capitalize(status.label)} style={styles.rowIcon} />
        <View style={styles.rowText}>
          <Text style={isRunning ? styles.task : styles.taskMuted} numberOfLines={1}>
            {subagent.nested ? "↳ " : ""}
            {title}
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {meta}
            {quiet ? (
              <Text style={subagent.stalled ? { color: theme.colors.statusWarning } : null}> · 💤 {quiet}</Text>
            ) : null}
          </Text>
          {isRunning && subagent.narration ? (
            <Text style={styles.stepText} numberOfLines={2}>
              💬 {subagent.narration}
            </Text>
          ) : null}
          {subagent.current ? (
            <Text style={styles.current} numberOfLines={1}>
              {subagent.current.step
                ? `${toolIcon(subagent.current.step.tool)} ${stepLabel(subagent.current.step)}`
                : "💭 Thinking…"}
            </Text>
          ) : null}
          {expanded && subagent.current?.output ? (
            <OutputPreview output={subagent.current.output} lines={NOW_OUTPUT_LINES} styles={styles} theme={theme} />
          ) : null}
        </View>
        {canExpand ? <Text style={styles.muted}>{expanded ? "▾" : "▸"}</Text> : null}
      </Pressable>
      {subagent.tasks.length > 0 && isRunning ? (
        <View style={styles.indented}>
          {subagent.tasks.map((task, index) => (
            <TaskRow key={`${index}-${task.text}`} task={task} styles={styles} />
          ))}
        </View>
      ) : null}
      {expanded && subagent.result ? (
        <Text style={[styles.muted, styles.indented]}>{subagent.result}</Text>
      ) : null}
      {expanded ? (
        <View style={styles.indented}>
          {subagent.recentSteps.map((step, index) => (
            <View key={`${index}-${step.at}`} style={styles.stepRow}>
              <Text style={styles.stepTime}>{timeLabel(step.at)}</Text>
              <Text style={styles.stepText} numberOfLines={2}>
                {toolIcon(step.tool)} {stepLabel(step)}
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
  const status = backgroundStatus(task, quietMsValue >= STALL_AFTER_MS);
  const quiet = quietMsValue > QUIET_SHOWN_AFTER_MS ? `💤 ${formatDuration(quietMsValue)}` : null;
  const left = isRunning && task.typicalMs !== null ? timeLeft(sinceMs(task.startedAt), task.typicalMs) : null;
  const meta = [
    task.kind === "monitor" ? "👁️ monitor" : "🐚 shell",
    isRunning
      ? [durationLabel(task.startedAt, null), left?.text].filter(Boolean).join(", ")
      : finishedLabel(task.startedAt, task.endedAt),
    task.exitCode !== null && task.exitCode !== 0 ? `exit ${task.exitCode}` : null,
    task.startedBy ? `🤖 ${task.startedBy}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const canExpand = task.command !== null || task.outputTail.length > 0 || task.latestEvent !== null;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${status.label}${task.count > 1 ? `, ${task.count} copies` : ""}, ${meta}${canExpand ? `, ${expanded ? "hide" : "show"} output` : ""}`}
        accessibilityState={{ expanded }}
        disabled={!canExpand}
        onPress={() => setExpanded((value) => !value)}
        style={styles.taskRow}
      >
        <Glyph icon={status.icon} label={status.tip ?? capitalize(status.label)} style={styles.rowIcon} />
        <View style={styles.rowText}>
          <View style={styles.titleRow}>
            <Text style={[isRunning ? styles.task : styles.taskMuted, styles.shrink]} numberOfLines={1}>
              {title}
            </Text>
            {task.count > 1 ? (
              <View style={styles.pill}>
                <Text style={styles.pillText}>×{task.count}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.muted} numberOfLines={1}>
            {meta}
            {quiet ? (
              <Text style={status.tone === "warning" ? { color: theme.colors.statusWarning } : null}> · {quiet}</Text>
            ) : null}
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
              📄 {task.logFile}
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
  const succeeded = build.result?.includes("SUCCEEDED") === true;
  const color = failed ? theme.colors.statusDanger : succeeded ? theme.colors.statusSuccess : theme.colors.foregroundMuted;
  const parts: { icon: string; tip: string; text: string }[] = [
    { icon: failed ? "❌" : succeeded ? "✅" : "🔨", tip: failed ? "Failed" : succeeded ? "Succeeded" : "Building", text: build.result ?? build.currentStep ?? "Building" },
    ...(build.compileSteps > 0 ? [{ icon: "⚙️", tip: "Compile steps", text: String(build.compileSteps) }] : []),
    ...(build.errors > 0 ? [{ icon: "⛔", tip: "Errors", text: String(build.errors) }] : []),
    ...(build.warnings > 0 ? [{ icon: "⚠️", tip: "Warnings", text: String(build.warnings) }] : []),
    ...(build.tests ? [{ icon: "🧪", tip: "Tests", text: build.tests }] : []),
  ];
  const label = [
    build.result ?? build.currentStep,
    countLabel(build.compileSteps, "compile step"),
    countLabel(build.errors, "error"),
    countLabel(build.warnings, "warning"),
    build.tests,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <View style={styles.statRow} accessible accessibilityLabel={label}>
      {parts.map((part) => (
        <View key={part.tip} style={styles.stat}>
          <Glyph icon={part.icon} label={part.tip} style={styles.statIcon} />
          <Text style={[styles.muted, styles.shrink, { color }]} numberOfLines={1}>
            {part.text}
          </Text>
        </View>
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

/**
 * Approved plans saved to `.context/plans`, newest first, each with what it is about. Agents are told
 * to read the newest one before carrying on planned work, so it is marked.
 */
function PlansSection({ plans, styles }: { plans: SavedPlan[]; styles: Styles }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Glyph icon="🗂️" label="Plans" style={styles.statusIcon} />
        <Text style={styles.cardTitle}>Plans</Text>
      </View>
      {plans.length === 0 ? (
        <Text style={styles.muted}>Plans you approve in plan mode are saved to .context/plans for every agent to read.</Text>
      ) : (
        plans.map((plan, index) => <PlanRow key={plan.fileName} plan={plan} newest={index === 0} styles={styles} />)
      )}
    </View>
  );
}

function PlanRow({ plan, newest, styles }: { plan: SavedPlan; newest: boolean; styles: Styles }) {
  const [expanded, setExpanded] = useState(false);
  const title = plan.title.replace(/^plan:\s*/i, "").replace(/`/g, "");
  const meta = [newest ? "📌 newest, agents follow this one" : null, savedLabel(plan.savedAt)]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${meta}${plan.summary ? `, ${expanded ? "show less" : "show more"}` : ""}`}
      accessibilityState={{ expanded }}
      disabled={!plan.summary}
      onPress={() => setExpanded((value) => !value)}
      style={[styles.row, styles.planRow]}
    >
      <View style={styles.titleRow}>
        <Text style={[styles.task, styles.planTitle]} numberOfLines={expanded ? undefined : 1}>
          {title}
        </Text>
        {plan.summary ? <Text style={styles.muted}>{expanded ? "▾" : "▸"}</Text> : null}
      </View>
      {plan.summary ? (
        <Text style={styles.stepText} numberOfLines={expanded ? undefined : 2}>
          {plan.summary}
        </Text>
      ) : null}
      <Text style={styles.muted}>{meta}</Text>
    </Pressable>
  );
}

/** Every icon the tab uses, grouped by where it appears, so none has to be remembered. */
const LEGEND: { title: string; items: [icon: string, meaning: string][] }[] = [
  {
    title: "Status",
    items: [
      ["⚡", "Working or running"],
      ["⚠️", "May be stuck: no sign of life for 5 minutes"],
      ["🔐", "Waiting for your permission"],
      ["📬", "Idle, with results it hasn't read"],
      ["📝", "Idle, with tasks still open"],
      ["💤", "Idle, or quiet for a while"],
      ["🚀", "Starting"],
      ["✅", "Done"],
      ["❌", "Error or failed"],
      ["⏹️", "Stopped or closed"],
    ],
  },
  {
    title: "Summary",
    items: [
      ["🎯", "The task it is on"],
      ["💬", "What it last said it is doing"],
      ["💭", "Thinking about its next step"],
      ["⏱", "How long it has run, and time left"],
      ["🤖", "Subagents; as a step, starting or waiting on one"],
      ["⏳", "Background commands running"],
      ["📋", "Tasks; as a step, updating the task list"],
    ],
  },
  {
    title: "Steps",
    items: [
      ["🐚", "Shell command, or its output"],
      ["👁️", "Monitor watching a command"],
      ["📖", "Reading a file"],
      ["✏️", "Editing a file"],
      ["💾", "Writing a file"],
      ["📓", "Editing a notebook"],
      ["🔍", "Searching files"],
      ["🌐", "Web search or fetch"],
      ["🔌", "MCP tool"],
      ["🧩", "Skill"],
      ["🔧", "Other tool"],
    ],
  },
  {
    title: "Builds and tests",
    items: [
      ["🔨", "Building"],
      ["🧪", "Running tests"],
      ["⚙️", "Compile steps"],
      ["⛔", "Errors"],
      ["⚠️", "Warnings"],
    ],
  },
  {
    title: "Other",
    items: [
      ["👋", "Nudge: ask the agent to check its progress"],
      ["✋", "Interrupt the current step"],
      ["×3", "The same command, running 3 times"],
      ["✓ 4 done", "Show or hide finished items"],
      ["▾", "Show tasks, subagents and commands"],
      ["🗂️", "Plans you approved, saved for every agent"],
      ["📌", "Newest plan, the one agents follow"],
      ["📄", "Log file a command writes to"],
    ],
  },
];

/** What every icon means, closed until its header is pressed. */
function LegendSection({ styles }: { styles: Styles }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <ToggleRow
        open={open}
        label={open ? "Hide the icon glossary" : "Show the icon glossary"}
        onToggle={() => setOpen((value) => !value)}
        style={styles.cardHeader}
        styles={styles}
      >
        <Glyph icon="📚" label="Icon glossary" style={styles.statusIcon} />
        <Text style={styles.cardTitle}>Icon glossary</Text>
        <Chevron open={open} styles={styles} />
      </ToggleRow>
      {open
        ? LEGEND.map((group) => (
            <View key={group.title} style={styles.legendGroup}>
              <Text style={styles.sectionTitle}>{group.title}</Text>
              <View style={styles.legendItems}>
                {group.items.map(([icon, meaning]) => (
                  <View key={`${group.title}-${icon}`} style={styles.legendItem}>
                    <Text style={styles.legendIcon}>{icon}</Text>
                    <Text style={[styles.muted, styles.shrink]}>{meaning}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))
        : null}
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

function agentStatus(agent: AgentProgress): Status {
  if (agent.stalled) {
    return { icon: "⚠️", label: "Stalled", tone: "warning" };
  }
  if (agent.attention === "permission") {
    return { icon: "🔐", label: "Needs permission", tone: "warning" };
  }
  switch (agent.status) {
    case "running":
      return { icon: "⚡", label: "Working", tone: "accent" };
    case "initializing":
      return { icon: "🚀", label: "Starting", tone: "accent" };
    case "error":
      return { icon: "❌", label: "Error", tone: "danger" };
    case "closed":
      return { icon: "⏹️", label: "Closed", tone: "muted" };
    default:
      if (agent.nudge?.reason === "missed-results") {
        return { icon: "📬", label: "Idle with unread results", tone: "warning", tip: "Unread results" };
      }
      if (agent.nudge?.reason === "open-tasks") {
        return { icon: "📝", label: "Idle with tasks open", tone: "muted", tip: "Tasks open" };
      }
      return { icon: "💤", label: "Idle", tone: "success" };
  }
}

/**
 * How long a stalled agent has been quiet, which is meant to grow, or when an idle one was last
 * active, which stays put.
 */
function statusTime(agent: AgentProgress): string | null {
  if (agent.status === "running" && !agent.stalled) {
    return null;
  }
  if (agent.stalled) {
    return formatDuration(agent.current ? quietMs(agent.current) : sinceMs(agent.lastActivityAt));
  }
  return agent.lastActivityAt ? `since ${clockLabel(agent.lastActivityAt)}` : null;
}

function subagentStatus(subagent: SubagentProgress): Status {
  if (subagent.stalled) {
    return { icon: "⚠️", label: "stalled", tone: "warning" };
  }
  switch (subagent.status) {
    case "running":
      return { icon: "⚡", label: "running", tone: "accent" };
    case "completed":
      return { icon: "✅", label: "completed", tone: "success" };
    case "failed":
      return { icon: "❌", label: "failed", tone: "danger" };
    default:
      return { icon: "⏹️", label: "canceled", tone: "muted" };
  }
}

/** A command that ended without finishing was stopped: killed, ended with its session, or gone quiet. */
function backgroundStatus(task: BackgroundTask, quiet: boolean): Status {
  if (task.status === "running") {
    return quiet ? { icon: "⚠️", label: "running, no output for a while", tone: "warning", tip: "Quiet" } : { icon: "⚡", label: "running", tone: "accent" };
  }
  if (task.status === "failed" || (task.exitCode !== null && task.exitCode !== 0)) {
    return { icon: "❌", label: task.exitCode !== null ? `failed, exit ${task.exitCode}` : "failed", tone: "danger", tip: "Failed" };
  }
  return task.status === "completed"
    ? { icon: "✅", label: "completed", tone: "success" }
    : { icon: "⏹️", label: "stopped", tone: "muted" };
}

const TOOL_ICONS: Record<string, string> = {
  Bash: "🐚",
  Monitor: "👁️",
  Read: "📖",
  Edit: "✏️",
  MultiEdit: "✏️",
  Write: "💾",
  NotebookEdit: "📓",
  Grep: "🔍",
  Glob: "🔍",
  WebFetch: "🌐",
  WebSearch: "🌐",
  Agent: "🤖",
  Task: "🤖",
  TodoWrite: "📋",
  TaskCreate: "📋",
  TaskUpdate: "📋",
  Skill: "🧩",
};

function toolIcon(tool: string): string {
  return TOOL_ICONS[tool] ?? (tool.startsWith("mcp__") ? "🔌" : "🔧");
}

/** `claude-opus-5-5` reads as `Opus 5.5`; a date suffix is dropped and other models are left as they are. */
function modelLabel(model: string): string {
  const claude = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(model);
  if (!claude) {
    return model;
  }
  const [, family = "", major, minor] = claude;
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ""}`;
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

/** How long since the step or its output last moved, for the stalled warning. */
function quietMs(current: CurrentActivity): number {
  return Math.min(sinceMs(current.since), current.output?.lastOutputAt ? sinceMs(current.output.lastOutputAt) : Infinity);
}

/** How long a running subagent has gone without a step or command output, once that is worth noting. */
function quietLabel(lastActivityAt: string | null, output: CommandOutput | null): string | null {
  const quiet = Math.min(sinceMs(lastActivityAt), output?.lastOutputAt ? sinceMs(output.lastOutputAt) : Infinity);
  return quiet > QUIET_SHOWN_AFTER_MS ? formatDuration(quiet) : null;
}

/** How long a run has left by its usual time, or that it has run over, and how far through it is. */
function timeLeft(elapsedMs: number, typicalMs: number): { text: string; fraction: number; over: boolean } {
  const leftMs = typicalMs - elapsedMs;
  return leftMs > 0
    ? { text: `~${formatDuration(leftMs)} left`, fraction: elapsedMs / typicalMs, over: false }
    : { text: `usually ${formatDuration(typicalMs)}`, fraction: 1, over: true };
}

/** When a plan was saved: how long ago today, or its date once it is a day old. */
function savedLabel(at: string): string {
  const ms = sinceMs(at);
  return ms < 24 * 60 * 60_000 ? `${formatDuration(ms)} ago` : new Date(at).toLocaleDateString();
}

/**
 * How long something finished took and when it finished, both fixed once it has ended. Without an end
 * time there is nothing to measure to, so neither is shown rather than a time that keeps growing.
 */
function finishedLabel(start: string | null, end: string | null): string | null {
  if (!end || Number.isNaN(Date.parse(end))) {
    return null;
  }
  const took = durationLabel(start, end);
  return [took ? `took ${took}` : null, `at ${clockLabel(end)}`].filter(Boolean).join(" · ");
}

/** The time of day for today, or the date and time for an earlier day. */
function clockLabel(at: string): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString()} ${time}`;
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
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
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
    statRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, columnGap: 12, rowGap: 2 },
    stat: { flexDirection: "row" as const, alignItems: "center" as const, gap: 4, flexShrink: 1 },
    statIcon: { fontSize: 12 },
    chevron: {
      width: 26,
      height: 26,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface2,
    },
    toggleRow: { borderRadius: 6, marginHorizontal: -6, paddingHorizontal: 6, paddingVertical: 4, marginVertical: -4 },
    toggleRowPressed: { backgroundColor: colors.surface2 },
    chevronText: { color: colors.foregroundMuted, fontSize: 12, lineHeight: 14 },
    sectionSummary: { flex: 1, flexDirection: "row" as const, alignItems: "center" as const, gap: 6 },
    donePill: {
      paddingVertical: 2,
      paddingHorizontal: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    donePillOpen: { backgroundColor: colors.surface2 },
    donePillText: { color: colors.foregroundMuted, fontSize: 12 },
    legendGroup: { gap: 4 },
    legendItems: { flexDirection: "row" as const, flexWrap: "wrap" as const, rowGap: 4 },
    legendItem: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 6,
      width: compact ? ("100%" as const) : ("50%" as const),
      paddingRight: 8,
    },
    legendIcon: { fontSize: 13, minWidth: 22, textAlign: "center" as const },
    chip: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 4,
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipIcon: { fontSize: 13 },
    chipText: { color: colors.foreground, fontSize: 13, fontWeight: "600" as const },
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
    statusIcon: { fontSize: 16 },
    time: { fontSize: 12, fontWeight: "600" as const },
    pill: {
      paddingVertical: 1,
      paddingHorizontal: 7,
      borderRadius: 9,
      backgroundColor: colors.surface2,
      maxWidth: compact ? 110 : 180,
    },
    pillText: { color: colors.foregroundMuted, fontSize: 11, fontWeight: "600" as const },
    now: {
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderLeftWidth: 3,
      borderRadius: 6,
      backgroundColor: colors.surface2,
    },
    nowHeader: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 8 },
    nowText: { flex: 1, color: colors.foreground, fontSize: 14 },
    iconLine: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 8 },
    lineIcon: { fontSize: 14, lineHeight: 20 },
    summary: { gap: 6 },
    summaryTask: { flex: 1, color: colors.foreground, fontSize: 14 },
    nudge: { gap: 6 },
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
    secondaryButton: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryText: { color: colors.foreground, fontSize: 13 },
    linkButton: { paddingVertical: 6, paddingHorizontal: 4 },
    linkText: { color: colors.foregroundMuted, fontSize: 13, textDecorationLine: "underline" as const },
    section: { gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
    sectionHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6 },
    sectionIcon: { fontSize: 13 },
    sectionTitle: { color: colors.foregroundMuted, fontSize: 12, fontWeight: "600" as const },
    sectionCount: { color: colors.foregroundMuted, fontSize: 12 },
    progressTrack: { flex: 1, height: 4, borderRadius: 2, overflow: "hidden" as const, backgroundColor: colors.surface2 },
    progressFill: { height: 4, borderRadius: 2 },
    planRow: { paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
    planTitle: { fontWeight: "600" as const },
    timeTrack: { flex: 0, alignSelf: "stretch" as const, height: 3, marginTop: 4 },
    row: { gap: 4 },
    rowIcon: { fontSize: 13, lineHeight: 20, width: 18 },
    rowText: { flex: 1, gap: 2 },
    titleRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6 },
    shrink: { flexGrow: 0, flexShrink: 1, flexBasis: "auto" as const },
    taskRow: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 8 },
    task: { flex: 1, color: colors.foreground, fontSize: 14 },
    taskMuted: { flex: 1, color: colors.foregroundMuted, fontSize: 14 },
    current: { color: colors.accent, fontSize: 13 },
    indented: { marginLeft: 26, gap: 4 },
    previewGap: { gap: 4, marginTop: 4 },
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
