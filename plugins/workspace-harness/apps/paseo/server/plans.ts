import type { PluginLifecycleEvents } from "@getpaseo/plugin/server";
import { savePlan } from "./core/plans.mts";

interface PendingPlan {
  cwd: string;
  text: string;
}

type PermissionRequested = PluginLifecycleEvents["agent.permission_requested"];
type PermissionResolved = PluginLifecycleEvents["agent.permission_resolved"];

/**
 * Saves approved plans to `.context/plans/`. Plan text arrives with the permission request;
 * the approval arrives later as a resolution, so pending plans are held until then.
 */
export class PlanRecorder {
  private readonly pending = new Map<string, PendingPlan>();

  onRequested({ agent, request }: PermissionRequested): void {
    if (request.kind !== "plan") {
      return;
    }
    const text = planText(request.detail, request.input);
    if (text) {
      this.pending.set(request.id, { cwd: agent.cwd, text });
    }
  }

  async onResolved({ agent, requestId, resolution }: PermissionResolved): Promise<void> {
    const pending = this.pending.get(requestId);
    if (!pending) {
      return;
    }
    this.pending.delete(requestId);
    if (resolution.behavior !== "allow") {
      return;
    }
    const edited = resolution.updatedInput?.plan;
    const text = typeof edited === "string" && edited.trim() ? edited : pending.text;
    await savePlan({ cwd: pending.cwd, text, approvedBy: `agent ${agent.id} (${agent.provider})` });
  }
}

function planText(detail: unknown, input: unknown): string | null {
  if (isRecord(detail) && detail.type === "plan" && typeof detail.text === "string") {
    return detail.text.trim() || null;
  }
  if (isRecord(input) && typeof input.plan === "string") {
    return input.plan.trim() || null;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
