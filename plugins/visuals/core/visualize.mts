import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { assemblePlanTemplate } from "./assemble.mts";
import { ensureContextDir } from "./context-dir.mts";
import { readGitInfo } from "./git-info.mts";
import { DEFAULT_EMOJIS, isSingleEmoji } from "./page-emoji.mts";
import { planTitle } from "./plan-title.mts";

export type StepStatus = "done" | "fail" | "ask" | "todo" | "blocked";
export type ChangeKind = "new" | "same" | "watch" | "stops";

export interface PlanStep {
  id: string;
  title: string;
  files: string[];
  doneWhen: string;
  check: "auto" | "manual";
  run: string | null;
  status: StepStatus;
  result: string | null;
  claim: boolean;
  proof: string | null;
  why: string | null;
  url: string | null;
}

export interface PlanQuestion {
  id: string;
  kind: "answer" | "assumed";
  text: string;
  def: string;
}

export interface PlanChange {
  kind: ChangeKind;
  text: string;
}

export interface PlanActivity {
  at: string;
  status: StepStatus | "drift" | "commit" | "plan";
  text: string;
  detail?: string;
}

export interface PlanFlow {
  title?: string;
  root: string;
  note?: string;
  branches: { status: StepStatus; when: string; then: string }[];
}

export interface StepProgress {
  status?: StepStatus;
  result?: string;
  claim?: boolean;
  proof?: string;
  why?: string;
  url?: string;
}

export const LOCAL_TRACKER = "local";

export type Tracker = string;

export interface PlanBoard {
  tracker: Tracker;
  id?: string;
  url?: string;
}

export interface PlanProgress {
  updatedAt?: string;
  steps?: Record<string, StepProgress>;
  drift?: string[];
  activity?: PlanActivity[];
  flow?: PlanFlow;
  board?: PlanBoard;
  lastCheck?: { at: string; fingerprint: string };
}

export interface ParsedPlan {
  title: string;
  emoji: string;
  outcome: string | null;
  label: "Plan" | "Suggestion" | null;
  approved: string | null;
  changes: PlanChange[];
  open: PlanQuestion[];
  steps: PlanStep[];
}

export interface PlanPage extends ParsedPlan {
  repo: string;
  file: string;
  path: string;
  slug: string;
  branch: string | null;
  updatedAt: string;
  drift: string[];
  activity: PlanActivity[];
  flow: PlanFlow | null;
  board: PlanBoard;
  text: string | null;
}

const STATUSES: readonly StepStatus[] = ["done", "fail", "ask", "todo", "blocked"];
const CHANGE_KINDS: readonly ChangeKind[] = ["new", "same", "watch", "stops"];
const VISUALS_DIR = join(".context", "visuals");
const PLACEHOLDER = "__PLAN_DATA__";
const TRACKING_FILE = join(".context", "tracking.json");

export function parsePlan(text: string): ParsedPlan {
  const approved = /<!--\s*approved\s+(\S+)/.exec(text)?.[1] ?? null;
  const lines = text.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  const field = (name: string) => {
    const pattern = new RegExp(`^\\s*(?:\\*\\*)?${name}(?:\\*\\*)?\\s*:\\s*(?:\\*\\*)?\\s*(.+)$`, "i");
    for (const line of lines) {
      const match = pattern.exec(line);
      if (match?.[1]) {
        return clean(match[1]);
      }
    }
    return null;
  };
  const type = field("Type")?.toLowerCase();
  const emoji = field("Emoji");
  return {
    title: planTitle(text) ?? "Plan",
    emoji: emoji && isSingleEmoji(emoji) ? emoji : DEFAULT_EMOJIS.plan,
    outcome: field("Outcome"),
    label: type === "plan" ? "Plan" : type === "suggestion" ? "Suggestion" : null,
    approved,
    changes: section(lines, /^changes\b/i).flatMap(parseChange),
    open: section(lines, /^open\b/i).flatMap(parseQuestion),
    steps: parseSteps(section(lines, /^steps\b/i)),
  };
}

export function applyProgress(steps: PlanStep[], progress: PlanProgress): PlanStep[] {
  return steps.map((step) => {
    const update = progress.steps?.[step.id];
    if (!update) {
      return step;
    }
    return {
      ...step,
      status: update.status && STATUSES.includes(update.status) ? update.status : step.status,
      result: update.result ?? step.result,
      claim: update.claim ?? step.claim,
      proof: update.proof ?? step.proof,
      why: update.why ?? step.why,
      url: update.url ?? step.url,
    };
  });
}

export function progressPath(planPath: string): string {
  return join(dirname(planPath), `${basename(planPath, ".md")}.progress.json`);
}

export async function readTracker(cwd: string): Promise<Tracker> {
  try {
    const value: unknown = JSON.parse(await readFile(join(cwd, TRACKING_FILE), "utf8"));
    const tracker = typeof value === "object" && value !== null && "tracker" in value ? value.tracker : null;
    const name = typeof tracker === "string" ? tracker.trim() : "";
    return name === "" || name.toLowerCase() === LOCAL_TRACKER ? LOCAL_TRACKER : name;
  } catch {
    return LOCAL_TRACKER;
  }
}

export async function buildPlanPage(cwd: string, planPath: string): Promise<PlanPage> {
  const [text, info, progress, git, tracker] = await Promise.all([
    readFile(planPath, "utf8"),
    stat(planPath),
    readProgress(progressPath(planPath)),
    readGitInfo(cwd),
    readTracker(cwd),
  ]);
  const plan = parsePlan(text);
  const slug = basename(planPath, ".md");
  return {
    ...plan,
    steps: applyProgress(plan.steps, progress),
    repo: basename(cwd),
    file: relative(cwd, planPath),
    path: planPath,
    slug,
    branch: git?.branch ?? null,
    updatedAt: progress.updatedAt ?? info.mtime.toISOString(),
    drift: progress.drift ?? [],
    activity: progress.activity ?? [],
    flow: progress.flow ?? null,
    board: { ...progress.board, tracker },
    text: plan.steps.length === 0 ? text.replace(/<!--[\s\S]*?-->/g, "").trim() : null,
  };
}

export function renderPage(template: string, page: PlanPage): string {
  return fillTemplate(template, PLACEHOLDER, page);
}

export function fillTemplate(template: string, placeholder: string, value: unknown): string {
  if (!template.includes(placeholder)) {
    throw new Error(`Template has no ${placeholder} placeholder`);
  }
  const data = JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return template.replace(placeholder, () => data);
}

export async function writePlanPage(cwd: string, planPath: string): Promise<string> {
  const [page, template] = await Promise.all([buildPlanPage(cwd, planPath), assemblePlanTemplate()]);
  await ensureContextDir(cwd);
  const dir = join(cwd, VISUALS_DIR);
  await mkdir(dir, { recursive: true });
  const out = join(dir, `${page.slug}.html`);
  await writeFile(out, renderPage(template, page), "utf8");
  return out;
}

export async function readProgress(path: string): Promise<PlanProgress> {
  try {
    const value: unknown = JSON.parse(await readFile(path, "utf8"));
    return isRecord(value) ? normalizeProgress(value) : {};
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return {};
    }
    throw new Error(`Could not read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function normalizeProgress(value: Record<string, unknown>): PlanProgress {
  const { updatedAt, steps, drift, activity, flow } = value;
  return {
    ...value,
    updatedAt: typeof updatedAt === "string" && !Number.isNaN(Date.parse(updatedAt)) ? updatedAt : undefined,
    steps: isRecord(steps) ? (Object.fromEntries(Object.entries(steps).filter(([, step]) => isRecord(step))) as Record<string, StepProgress>) : undefined,
    drift: Array.isArray(drift) ? drift.filter((file): file is string => typeof file === "string") : undefined,
    activity: Array.isArray(activity) ? activity.filter(isActivity) : undefined,
    flow: isRecord(flow) && typeof flow.root === "string" && Array.isArray(flow.branches)
      ? ({ ...flow, branches: flow.branches.filter(isFlowBranch) } as PlanFlow)
      : undefined,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isActivity(value: unknown): value is PlanActivity {
  return isRecord(value) && typeof value.at === "string" && typeof value.text === "string";
}

function isFlowBranch(value: unknown): boolean {
  return isRecord(value) && typeof value.when === "string" && typeof value.then === "string";
}

function section(lines: string[], name: RegExp): string[] {
  const start = lines.findIndex((line) => /^#{2,}\s/.test(line.trim()) && name.test(line.trim().replace(/^#+\s*/, "")));
  if (start === -1) {
    return [];
  }
  const end = lines.findIndex((line, index) => index > start && /^#{1,6}\s/.test(line.trim()));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

function parseChange(line: string): PlanChange[] {
  const match = /^\s*[-*]\s*(?:\*\*)?(new|same|watch|stops)(?:\*\*)?\s*:\s*(.+)$/i.exec(line);
  const kind = match?.[1]?.toLowerCase() as ChangeKind | undefined;
  return match?.[2] && kind && CHANGE_KINDS.includes(kind) ? [{ kind, text: clean(match[2]) }] : [];
}

function parseQuestion(line: string): PlanQuestion[] {
  const match = /^\s*[-*]\s*(Q\d+)\s+(needs-answer|assumed)\s*:\s*(.+)$/i.exec(line);
  if (!match?.[1] || !match[2] || !match[3]) {
    return [];
  }
  const [question = "", def = ""] = match[3].split(/\s*(?:→|->)\s*default\s*:\s*/i);
  return [{
    id: match[1].toUpperCase(),
    kind: match[2].toLowerCase() === "assumed" ? "assumed" : "answer",
    text: clean(question),
    def: clean(def) || "Not stated",
  }];
}

function parseSteps(lines: string[]): PlanStep[] {
  const steps: PlanStep[] = [];
  for (const line of lines) {
    const head = /^\s*[-*]\s*(S\d+)\s+(.+)$/i.exec(line);
    if (head?.[1] && head[2]) {
      steps.push({
        id: head[1].toUpperCase(),
        title: clean(head[2]),
        files: [],
        doneWhen: "",
        check: "manual",
        run: null,
        status: "todo",
        result: null,
        claim: false,
        proof: null,
        why: null,
        url: null,
      });
      continue;
    }
    const step = steps.at(-1);
    const prop = /^\s+(files|done-when|check|run)\s*:\s*(.*)$/i.exec(line);
    if (!step || !prop?.[1]) {
      continue;
    }
    setField(step, prop[1].toLowerCase(), clean(prop[2] ?? ""));
  }
  return steps.map((step) => ({ ...step, run: step.check === "auto" ? (step.run ?? soleCommand(step.doneWhen)) : null }));
}

function setField(step: PlanStep, key: string, value: string): void {
  if (key === "files") {
    step.files = /^none$/i.test(value) ? [] : value.split(",").map((file) => file.trim().replace(/^`|`$/g, "")).filter(Boolean);
  } else if (key === "done-when") {
    step.doneWhen = value;
  } else if (key === "run") {
    step.run = value.replace(/^`|`$/g, "") || null;
  } else {
    step.check = /^auto$/i.test(value) ? "auto" : "manual";
  }
}

function soleCommand(doneWhen: string): string | null {
  const commands = [...doneWhen.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? "");
  return commands.length === 1 && /\s/.test(commands[0] ?? "") ? (commands[0] ?? null) : null;
}

function clean(value: string): string {
  return value.replace(/\*\*/g, "").trim();
}
