import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const taskStatusSchema = z.enum(["pending", "in_progress", "completed"]);

export const progressTaskSchema = z.object({
  text: z.string(),
  activeText: z.string().nullable(),
  status: taskStatusSchema,
});

export const agentProgressSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  provider: z.string(),
  status: z.string(),
  tasks: z.array(progressTaskSchema),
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
export type SavedPlan = z.infer<typeof savedPlanSchema>;
