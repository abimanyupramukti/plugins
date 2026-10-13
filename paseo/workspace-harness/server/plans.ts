import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PluginLifecycleEvents } from "@getpaseo/plugin/server";
import type { SavedPlan } from "../shared/progress";
import { ensureContextDir } from "./context-dir";

const PLANS_DIR = join(".context", "plans");
const MAX_SLUG_LENGTH = 60;
const MAX_NAME_ATTEMPTS = 50;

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
    const header = `<!-- approved ${new Date().toISOString()} by agent ${agent.id} (${agent.provider}) -->`;
    await savePlan(pending.cwd, `${header}\n\n${text.trim()}\n`, text);
  }
}

/** Lists saved plans, newest first. */
export async function listSavedPlans(cwd: string): Promise<SavedPlan[]> {
  const dir = join(cwd, PLANS_DIR);
  let names: string[];
  try {
    names = (await readdir(dir)).filter((name) => name.endsWith(".md"));
  } catch {
    return [];
  }
  const plans = await Promise.all(
    names.map(async (fileName) => {
      const path = join(dir, fileName);
      const [content, info] = await Promise.all([readFile(path, "utf8"), stat(path)]);
      return { fileName, title: planTitle(content) ?? fileName, savedAt: info.mtime.toISOString() };
    }),
  );
  return plans.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

async function savePlan(cwd: string, content: string, text: string): Promise<void> {
  await ensureContextDir(cwd);
  const dir = join(cwd, PLANS_DIR);
  await mkdir(dir, { recursive: true });
  const baseName = `${new Date().toISOString().slice(0, 10)}-${slugify(planTitle(text) ?? "plan")}`;
  for (let attempt = 1; attempt <= MAX_NAME_ATTEMPTS; attempt += 1) {
    const fileName = attempt === 1 ? `${baseName}.md` : `${baseName}-${attempt}.md`;
    try {
      await writeFile(join(dir, fileName), content, { encoding: "utf8", flag: "wx" });
      return;
    } catch (error) {
      if (!isExistingFile(error)) {
        throw error;
      }
    }
  }
  throw new Error(`Could not find a free plan file name for ${baseName}`);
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

/** The first Markdown heading, or else the first non-empty line, skipping HTML comments. */
function planTitle(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("<!--"));
  const heading = lines.find((line) => line.startsWith("#"));
  const title = (heading ?? lines[0])?.replace(/^#+\s*/, "").trim();
  return title || null;
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, "");
  return slug || "plan";
}

function isExistingFile(error: unknown): boolean {
  return isRecord(error) && error.code === "EEXIST";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
