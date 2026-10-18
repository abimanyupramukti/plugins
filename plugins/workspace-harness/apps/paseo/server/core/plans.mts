// Generated from plugins/workspace-harness/core by scripts/sync-core.mts. Edit the original.
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ensureContextDir } from "./context-dir.mts";

export interface SavedPlan {
  fileName: string;
  title: string;
  /** What the plan is about, in plain text: the opening of its context or problem section. */
  summary: string | null;
  savedAt: string;
}

export interface PlanApproval {
  cwd: string;
  text: string;
  /** Who approved it, e.g. "agent 1234 (claude)"; written into the file header. */
  approvedBy: string;
}

const PLANS_DIR = join(".context", "plans");
const MAX_SLUG_LENGTH = 60;
const MAX_NAME_ATTEMPTS = 50;
const MAX_SUMMARY_LENGTH = 600;
/** Sections that say what a plan is for, so their opening paragraph is its summary. */
const SUMMARY_SECTION = /^(?:context|problem|summary|goals?|overview|background|motivation|why)\b/i;
/** A line that records where a plan came from or its state rather than what it is about. */
const METADATA_LINE = /^(?:\*\*)?(?:source|sources|status|date|updated|owner|author|ticket|issue|branch|pr|linear|jira)s?(?:\*\*)?\s*:/i;

/** Writes an approved plan to `.context/plans/<date>-<slug>.md` without overwriting. Returns the path. */
export async function savePlan({ cwd, text, approvedBy }: PlanApproval): Promise<string> {
  await ensureContextDir(cwd);
  const dir = join(cwd, PLANS_DIR);
  await mkdir(dir, { recursive: true });
  const header = `<!-- approved ${new Date().toISOString()} by ${approvedBy} -->`;
  const content = `${header}\n\n${text.trim()}\n`;
  const baseName = `${new Date().toISOString().slice(0, 10)}-${slugify(planTitle(text) ?? "plan")}`;
  for (let attempt = 1; attempt <= MAX_NAME_ATTEMPTS; attempt += 1) {
    const path = join(dir, attempt === 1 ? `${baseName}.md` : `${baseName}-${attempt}.md`);
    try {
      await writeFile(path, content, { encoding: "utf8", flag: "wx" });
      return path;
    } catch (error) {
      if (!isExistingFile(error)) {
        throw error;
      }
    }
  }
  throw new Error(`Could not find a free plan file name for ${baseName}`);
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
      return {
        fileName,
        title: planTitle(content) ?? fileName,
        summary: planSummary(content),
        savedAt: info.mtime.toISOString(),
      };
    }),
  );
  return plans.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** The first Markdown heading, or else the first non-empty line, skipping HTML comments. */
export function planTitle(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("<!--"));
  const heading = lines.find((line) => line.startsWith("#"));
  const title = (heading ?? lines[0])?.replace(/^#+\s*/, "").trim();
  return title || null;
}

/**
 * The opening paragraph of the plan's Context, Problem, Goal or similar section, or else the first
 * paragraph after its title, as plain text. A list becomes one line with its items separated by `;`.
 */
export function planSummary(text: string): string | null {
  const lines = text.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  const heading = (line: string) => /^#{1,6}\s/.test(line.trim());
  const section = lines.findIndex((line) => /^#{2,}\s/.test(line.trim()) && SUMMARY_SECTION.test(line.trim().replace(/^#+\s*/, "")));
  const title = lines.findIndex(heading);
  const summary = (section !== -1 ? firstParagraph(lines, section + 1) : null) ?? firstParagraph(lines, title + 1);
  return summary ? truncate(summary, MAX_SUMMARY_LENGTH) : null;
}

/**
 * The first paragraph from `start` up to the next heading, skipping code blocks and metadata such as
 * `Source: …` or `Status: …`.
 */
function firstParagraph(lines: string[], start: number): string | null {
  let body: string[] = [];
  let inCode = false;
  for (const raw of [...lines.slice(start), ""]) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      continue;
    }
    const isHeading = /^#{1,6}\s/.test(line);
    if (line && !isHeading) {
      body.push(line);
      continue;
    }
    if (body.length > 0 && !(body.length === 1 && METADATA_LINE.test(body[0] ?? ""))) {
      return plainText(body);
    }
    body = [];
    if (isHeading) {
      return null;
    }
  }
  return null;
}

function plainText(lines: string[]): string {
  return lines
    .map((line) => line.replace(/^(?:[-*•]|\d+[.)])\s+/, "").replace(/^>\s*/, ""))
    .join(lines.some((line) => /^(?:[-*•]|\d+[.)])\s/.test(line)) ? "; " : " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1).trimEnd()}…` : value;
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
  return typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST";
}
