import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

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

/**
 * A subagent the agent started in its own session, such as Claude's Agent tool. The detail fields
 * come from Claude Code's subagent transcripts; other providers report status only.
 */
export const subagentProgressSchema = z.object({
  id: z.string(),
  type: z.string().nullable(),
  description: z.string().nullable(),
  status: subagentStatusSchema,
  nested: z.boolean(),
  steps: z.number().nullable(),
  startedAt: z.string().nullable(),
  lastActivityAt: z.string().nullable(),
  recentSteps: z.array(subagentStepSchema),
  tasks: z.array(progressTaskSchema),
  result: z.string().nullable(),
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
});

export const agentProgressSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  provider: z.string(),
  status: z.string(),
  tasks: z.array(progressTaskSchema),
  subagents: z.array(subagentProgressSchema),
  backgroundTasks: z.array(backgroundTaskSchema),
});

export const savedPlanSchema = z.object({
  fileName: z.string(),
  title: z.string(),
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

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type ProgressTask = z.infer<typeof progressTaskSchema>;
export type AgentProgress = z.infer<typeof agentProgressSchema>;
export type SubagentProgress = z.infer<typeof subagentProgressSchema>;
export type SubagentStep = z.infer<typeof subagentStepSchema>;
export type BackgroundTask = z.infer<typeof backgroundTaskSchema>;
export type BuildProgress = z.infer<typeof buildProgressSchema>;
export type SavedPlan = z.infer<typeof savedPlanSchema>;
