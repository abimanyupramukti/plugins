import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** How long a running agent, subagent or command can go without any activity before it is flagged. */
export const STALL_AFTER_MS = 5 * 60_000;

export const taskStatusSchema = z.enum(["pending", "in_progress", "completed"]);

export const progressTaskSchema = z.object({
  text: z.string(),
  activeText: z.string().nullable(),
  status: taskStatusSchema,
});

export const subagentStatusSchema = z.enum(["running", "completed", "failed", "canceled"]);

export const subagentStepSchema = z.object({
  tool: z.string(),
  summary: z.string().nullable(),
  at: z.string().nullable(),
});

/** What a background command's xcodebuild output says about the build so far. */
export const buildProgressSchema = z.object({
  currentStep: z.string().nullable(),
  compileSteps: z.number(),
  errors: z.number(),
  warnings: z.number(),
  firstErrors: z.array(z.string()),
  /** Such as `BUILD SUCCEEDED` or `TEST FAILED`, once xcodebuild prints it. */
  result: z.string().nullable(),
  /** xcodebuild's test summary, such as `Executed 313 tests, with 0 failures`. */
  tests: z.string().nullable(),
});

/**
 * The live output of a command still running in the foreground, read from the file Claude Code
 * streams it to and deletes when the command ends.
 */
export const commandOutputSchema = z.object({
  lastOutputAt: z.string().nullable(),
  outputTail: z.array(z.string()),
  build: buildProgressSchema.nullable(),
});

/**
 * What an agent or subagent is doing right now: a tool call still waiting for its result, with
 * the output of a foreground command, or nothing while the model is writing its next step.
 */
export const currentActivitySchema = z.object({
  step: subagentStepSchema.nullable(),
  /** When the current step started, or when the model started on its next step. */
  since: z.string().nullable(),
  output: commandOutputSchema.nullable(),
  /** How long the step's command usually takes, when it is a build or test run seen before. */
  typicalMs: z.number().nullable(),
});

/**
 * A subagent the agent started in its own session, such as Claude's Agent tool. The detail fields
 * come from Claude Code's subagent transcripts; other providers report status only.
 */
export const subagentProgressSchema = z.object({
  id: z.string(),
  type: z.string().nullable(),
  description: z.string().nullable(),
  status: subagentStatusSchema,
  /** Running, but nothing has happened for a while: no new step and no command output. */
  stalled: z.boolean(),
  nested: z.boolean(),
  /** The model of the subagent's latest reply, such as `claude-opus-5-5`. */
  model: z.string().nullable(),
  /** The opening of the subagent's latest message, which is usually what it says it is doing. */
  narration: z.string().nullable(),
  steps: z.number().nullable(),
  startedAt: z.string().nullable(),
  lastActivityAt: z.string().nullable(),
  /** When it gave its final answer or handed back; null while running or when that isn't known. */
  endedAt: z.string().nullable(),
  current: currentActivitySchema.nullable(),
  recentSteps: z.array(subagentStepSchema),
  tasks: z.array(progressTaskSchema),
  result: z.string().nullable(),
});

/**
 * A command the agent, or one of its subagents, left running in the background: a shell command
 * started with `run_in_background` or moved there after timing out, or a Monitor. Read from Claude
 * Code's transcripts and the output file it streams each command to.
 */
export const backgroundTaskSchema = z.object({
  id: z.string(),
  kind: z.enum(["shell", "monitor"]),
  description: z.string().nullable(),
  command: z.string().nullable(),
  /** The subagent that started it, or null for the agent itself. */
  startedBy: z.string().nullable(),
  status: subagentStatusSchema,
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  lastOutputAt: z.string().nullable(),
  exitCode: z.number().nullable(),
  summary: z.string().nullable(),
  /** The last event a Monitor delivered. */
  latestEvent: z.string().nullable(),
  /** The file the command sends its output to with `>` or `tee`, which is followed instead. */
  logFile: z.string().nullable(),
  outputTail: z.array(z.string()),
  build: buildProgressSchema.nullable(),
  /**
   * How long this command usually takes, when it is a build or test run: the median of its last
   * successful runs in the same project.
   */
  typicalMs: z.number().nullable(),
  /** Running commands with the same description and starter, such as a re-armed Monitor, merged into this newest one. */
  count: z.number(),
});

/**
 * Why the agent could use a nudge: it is running but stalled; it is idle and missed results that
 * came in after its turn, or a subagent of its stalled; or it is idle with tasks still open, which
 * often just means it is waiting for you. The details are what it should look at, and go into the
 * nudge message.
 */
export const agentNudgeSchema = z.object({
  reason: z.enum(["stalled", "missed-results", "open-tasks"]),
  details: z.array(z.string()),
});

export const agentProgressSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  provider: z.string(),
  model: z.string().nullable(),
  /** The opening of the agent's latest message, such as "Drafting the PR body while the build runs." */
  narration: z.string().nullable(),
  status: z.string(),
  /** Paseo's reason the agent needs you; `permission` means it is blocked on a permission prompt. */
  attention: z.enum(["finished", "error", "permission"]).nullable(),
  /** The latest sign of life from Paseo or the Claude transcript, whichever is newer. */
  lastActivityAt: z.string().nullable(),
  /** Only while the agent is running; detail comes from the Claude transcript. */
  current: currentActivitySchema.nullable(),
  /** Running, but nothing has happened for a while and it is not waiting on you or a subagent. */
  stalled: z.boolean(),
  nudge: agentNudgeSchema.nullable(),
  tasks: z.array(progressTaskSchema),
  subagents: z.array(subagentProgressSchema),
  backgroundTasks: z.array(backgroundTaskSchema),
});

export const savedPlanSchema = z.object({
  fileName: z.string(),
  title: z.string(),
  /** What the plan is about: the opening paragraph of its Context or Problem section, as plain text. */
  summary: z.string().nullable(),
  savedAt: z.string(),
});

export const workspaceProgress = defineRpc({
  name: "progress.get",
  input: z.object({ workspaceId: z.string(), cwd: z.string() }),
  output: z.object({
    agents: z.array(agentProgressSchema),
    plans: z.array(savedPlanSchema),
  }),
});

/**
 * Wakes an agent up to check its progress. A running agent gets the message added to its current
 * turn, or with `interrupt`, has that turn stopped first; an idle one starts a new turn. The panel
 * passes the nudge it is showing, so sending never waits on a fresh progress read.
 */
export const nudgeAgent = defineRpc({
  name: "agents.nudge",
  input: z.object({ agentId: z.string(), interrupt: z.boolean(), nudge: agentNudgeSchema.nullable() }),
  output: z.object({ sent: z.boolean(), reason: z.string().nullable() }),
});

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type ProgressTask = z.infer<typeof progressTaskSchema>;
export type AgentProgress = z.infer<typeof agentProgressSchema>;
export type AgentNudge = z.infer<typeof agentNudgeSchema>;
export type SubagentProgress = z.infer<typeof subagentProgressSchema>;
export type SubagentStep = z.infer<typeof subagentStepSchema>;
export type BackgroundTask = z.infer<typeof backgroundTaskSchema>;
export type BuildProgress = z.infer<typeof buildProgressSchema>;
export type CommandOutput = z.infer<typeof commandOutputSchema>;
export type CurrentActivity = z.infer<typeof currentActivitySchema>;
export type SavedPlan = z.infer<typeof savedPlanSchema>;
