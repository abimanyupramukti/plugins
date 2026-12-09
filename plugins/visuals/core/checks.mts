import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runGit } from "./git.mts";
import { readGitInfo } from "./git-info.mts";
import {
  type PlanActivity,
  type PlanProgress,
  type PlanStep,
  type StepStatus,
  applyProgress,
  parsePlan,
  progressPath,
  readProgress,
} from "./visualize.mts";

export interface CommandResult {
  ok: boolean;
  output: string;
  timedOut?: boolean;
}

export type RunCommand = (cwd: string, command: string, timeoutMs: number) => Promise<CommandResult>;
export type ListChanged = (cwd: string) => Promise<string[]>;

export interface CheckOutcome {
  id: string;
  title: string;
  command: string;
  before: StepStatus;
  after: StepStatus;
  output: string;
  falseClaim: boolean;
}

export interface CheckReport {
  outcomes: CheckOutcome[];
  skipped: string[];
  notAllowed: string[];
  drift: string[];
  newDrift: string[];
}

export interface CheckOptions {
  run?: RunCommand;
  listChanged?: ListChanged;
  now?: Date;
  timeoutMs?: number;
  budgetMs?: number;
  allow?: (command: string) => boolean;
}

const COMMAND_TIMEOUT_MS = 120_000;
const MIN_COMMAND_MS = 1_000;
const OUTPUT_LINES = 20;
const OUTPUT_CHARS = 2_000;
const MAX_ACTIVITY = 50;
const PLANS_DIR = join(".context", "plans");

export const runShell: RunCommand = (cwd, command, timeoutMs) =>
  new Promise((resolve) => {
    execFile("/bin/sh", ["-c", command], { cwd, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
      const output = tail(`${stdout}${stderr}`);
      resolve({ ok: !error, output: error && !output ? exitText(error) : output, ...(error?.killed ? { timedOut: true } : {}) });
    });
  });

export async function changedFiles(cwd: string): Promise<string[]> {
  const git = await readGitInfo(cwd);
  const [branch, working, untracked] = await Promise.all([
    git ? runGit(cwd, ["diff", "--name-only", `${git.remote}/${git.base}...HEAD`]) : null,
    runGit(cwd, ["diff", "--name-only", "HEAD"]),
    runGit(cwd, ["ls-files", "--others", "--exclude-standard"]),
  ]);
  const files = [branch, working, untracked].flatMap((out) => (out ? out.split("\n") : []));
  return [...new Set(files.map((file) => file.trim()).filter(Boolean))].sort();
}

export function driftFiles(changed: string[], steps: PlanStep[]): string[] {
  const listed = steps.flatMap((step) => step.files).map((file) => file.replace(/\/+$/, ""));
  return changed.filter(
    (file) => !file.startsWith(".context/") && !listed.some((path) => file === path || file.startsWith(`${path}/`)),
  );
}

export async function runChecks(cwd: string, planPath: string, options: CheckOptions = {}): Promise<CheckReport> {
  const run = options.run ?? runShell;
  const now = options.now ?? new Date();
  const [text, progress] = await Promise.all([readFile(planPath, "utf8"), readProgress(progressPath(planPath))]);
  const steps = applyProgress(parsePlan(text).steps, progress);
  const updates = { ...progress.steps };
  const outcomes: CheckOutcome[] = [];
  const skipped: string[] = [];
  const notAllowed: string[] = [];
  const deadline = performance.now() + (options.budgetMs ?? Number.POSITIVE_INFINITY);

  for (const step of steps) {
    if (!step.run) {
      continue;
    }
    if (options.allow && !options.allow(step.run)) {
      notAllowed.push(step.id);
      continue;
    }
    const remaining = deadline - performance.now();
    if (remaining < MIN_COMMAND_MS) {
      skipped.push(step.id);
      continue;
    }
    const result = await run(cwd, step.run, Math.min(options.timeoutMs ?? COMMAND_TIMEOUT_MS, remaining));
    if (result.timedOut) {
      skipped.push(step.id);
      continue;
    }
    const after: StepStatus = result.ok ? "done" : "fail";
    outcomes.push({
      id: step.id,
      title: step.title,
      command: step.run,
      before: step.status,
      after,
      output: result.output,
      falseClaim: !result.ok && (step.status === "done" || step.claim),
    });
    updates[step.id] = {
      ...updates[step.id],
      status: after,
      claim: false,
      result: result.ok ? "Check passed" : `Check failed: ${lastLine(result.output) || "no output"}`,
      proof: `$ ${step.run}\n${result.output}`.trim(),
      why: result.ok ? "check passed" : "check failed",
    };
  }

  const drift = driftFiles(await (options.listChanged ?? changedFiles)(cwd), steps);
  const newDrift = drift.filter((file) => !(progress.drift ?? []).includes(file));
  const at = clock(now);
  const activity: PlanActivity[] = [
    ...outcomes
      .filter((outcome) => outcome.before !== outcome.after)
      .map((outcome) => ({
        at,
        status: outcome.after,
        text: `Step ${outcome.id.replace(/\D/g, "")} check ${outcome.after === "done" ? "passed" : "failed"}`,
        detail: outcome.falseClaim ? `It was ${claimWording(outcome)} before` : outcome.command,
      })),
    ...newDrift.map((file) => ({ at, status: "drift" as const, text: "File not in plan", detail: file })),
  ];

  const next: PlanProgress = {
    ...progress,
    updatedAt: now.toISOString(),
    steps: updates,
    drift,
    activity: [...activity, ...(progress.activity ?? [])].slice(0, MAX_ACTIVITY),
  };
  await writeFile(progressPath(planPath), `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return { outcomes, skipped, notAllowed, drift, newDrift };
}

export function claimWording(outcome: CheckOutcome): string {
  return outcome.before === "done" ? "marked done" : "claimed done";
}

export async function activePlan(cwd: string): Promise<string | null> {
  const dir = join(cwd, PLANS_DIR);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return null;
  }
  const tracked = await Promise.all(
    names
      .filter((name: string) => name.endsWith(".progress.json"))
      .map(async (name: string) => ({ plan: join(dir, name.replace(/\.progress\.json$/, ".md")), mtime: (await stat(join(dir, name))).mtimeMs })),
  );
  for (const { plan } of tracked.sort((a, b) => b.mtime - a.mtime)) {
    if (await exists(plan)) {
      return plan;
    }
  }
  return null;
}

export async function workFingerprint(cwd: string, planPath: string): Promise<string> {
  const [head, status, diff, untracked, plan] = await Promise.all([
    runGit(cwd, ["rev-parse", "HEAD"]),
    runGit(cwd, ["status", "--porcelain"]),
    runGit(cwd, ["diff", "HEAD"]),
    runGit(cwd, ["ls-files", "--others", "--exclude-standard"]),
    readFile(planPath, "utf8"),
  ]);
  const untrackedFiles = (untracked ?? "").split("\n").filter(Boolean);
  const untrackedHashes = await Promise.all(untrackedFiles.map(async (file) => `${file}:${await contentHash(join(cwd, file))}`));
  return createHash("sha256").update([head, status, diff, ...untrackedHashes, plan].join("\0")).digest("hex");
}

async function contentHash(path: string): Promise<string> {
  try {
    return createHash("sha256").update(await readFile(path)).digest("hex");
  } catch {
    return "unreadable";
  }
}

export async function recordFingerprint(planPath: string, fingerprint: string, now = new Date()): Promise<void> {
  const progress = await readProgress(progressPath(planPath));
  const next = { ...progress, lastCheck: { at: now.toISOString(), fingerprint } };
  await writeFile(progressPath(planPath), `${JSON.stringify(next, null, 2)}\n`, "utf8");
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

function exitText(error: Error & { code?: unknown; killed?: boolean }): string {
  if (error.killed) {
    return "Timed out";
  }
  return typeof error.code === "number" ? `Exited with code ${error.code}, no output` : error.message;
}

function tail(output: string): string {
  const all = output.trimEnd().split("\n");
  const cut = all.length - OUTPUT_LINES;
  const kept = all.slice(-OUTPUT_LINES).join("\n");
  const lines = cut > 0 ? `[${cut} earlier lines cut]\n${kept}` : kept;
  return lines.length > OUTPUT_CHARS ? `…${lines.slice(-OUTPUT_CHARS)}` : lines;
}

function lastLine(output: string): string {
  return output.trim().split("\n").at(-1)?.trim().slice(0, 160) ?? "";
}

function clock(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
