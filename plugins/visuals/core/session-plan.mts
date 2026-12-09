import { basename } from "node:path";

const FILE_WRITING_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const PLAN_SCRIPTS = /visuals\/(?:[^\s"']*\/)?scripts\/(?:check|render)\.mts/;

interface ToolUse {
  name: string;
  input: Record<string, unknown>;
}

export function sessionWorkedOnPlan(transcript: string, planPath: string): boolean {
  const planName = basename(planPath).replace(/\.md$/, "");
  return toolUses(transcript).some((use) => writesPlanFiles(use, planName) || runsPlanScript(use));
}

function writesPlanFiles(use: ToolUse, planName: string): boolean {
  const path = use.input.file_path ?? use.input.notebook_path;
  if (!FILE_WRITING_TOOLS.has(use.name) || typeof path !== "string") {
    return false;
  }
  const file = basename(path);
  return file === `${planName}.md` || file === `${planName}.progress.json`;
}

function runsPlanScript(use: ToolUse): boolean {
  return use.name === "Bash" && typeof use.input.command === "string" && PLAN_SCRIPTS.test(use.input.command);
}

function toolUses(transcript: string): ToolUse[] {
  return transcript.split("\n").flatMap((line) => {
    const content = parsedLine(line)?.message?.content;
    if (!Array.isArray(content)) {
      return [];
    }
    return content.filter(
      (block): block is ToolUse =>
        block?.type === "tool_use" && typeof block.name === "string" && typeof block.input === "object" && block.input !== null,
    );
  });
}

function parsedLine(line: string): { message?: { content?: unknown } } | null {
  if (!line.trim()) {
    return null;
  }
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}
