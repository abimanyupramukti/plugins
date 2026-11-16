import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export const SWIFTLINT_CONFIG_FILE = ".swiftlint.yml";

const EDIT_TOOLS: ReadonlySet<string> = new Set(["Edit", "Write", "MultiEdit"]);
const MAX_REPORTED_OUTPUT = 4000;
const VIOLATION_LINE = /^.+:\d+(?::\d+)?: (?:warning|error): /;

export function editedSwiftFile(input: Record<string, unknown>, cwd: string): string | null {
  const toolName = input.tool_name;
  const toolInput = input.tool_input;
  if (typeof toolName !== "string" || !EDIT_TOOLS.has(toolName) || typeof toolInput !== "object" || toolInput === null) {
    return null;
  }
  const filePath = (toolInput as Record<string, unknown>).file_path;
  if (typeof filePath !== "string" || !filePath.endsWith(".swift")) {
    return null;
  }
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

export function configCandidates(file: string, gitRoot: string): string[] {
  const root = resolve(gitRoot);
  let directory = dirname(resolve(file));
  if (!isInside(directory, root)) {
    return [];
  }
  const candidates: string[] = [];
  while (true) {
    candidates.push(join(directory, SWIFTLINT_CONFIG_FILE));
    if (directory === root) {
      return candidates;
    }
    directory = dirname(directory);
  }
}

export function violationLines(output: string): string[] {
  return output
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => VIOLATION_LINE.test(line));
}

export function lintReport(file: string, config: string, violations: readonly string[]): string {
  const listed = truncate(violations.join("\n"));
  return [
    `SwiftLint (${config}) reports ${violations.length} violation${violations.length === 1 ? "" : "s"} in ${file}:`,
    listed,
    "Fix the ones on lines you wrote or changed; leave violations that were already on lines you didn't touch.",
  ].join("\n");
}

export function contextOutput(text: string): string {
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: text } });
}

function isInside(directory: string, root: string): boolean {
  const path = relative(root, directory);
  return path === "" || (!path.startsWith(`..${sep}`) && path !== ".." && !isAbsolute(path));
}

function truncate(text: string): string {
  return text.length > MAX_REPORTED_OUTPUT ? `${text.slice(0, MAX_REPORTED_OUTPUT)}…` : text;
}
