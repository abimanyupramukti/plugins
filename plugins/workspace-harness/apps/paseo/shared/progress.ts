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

export const agentProgressSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  provider: z.string(),
  status: z.string(),
  tasks: z.array(progressTaskSchema),
  subagents: z.array(subagentProgressSchema),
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
export type SavedPlan = z.infer<typeof savedPlanSchema>;
