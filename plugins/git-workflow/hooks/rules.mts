export const COMMITLINT_CONFIG_FILES: readonly string[] = [
  ...["js", "cjs", "mjs", "ts", "cts", "mts"].map((extension) => `commitlint.config.${extension}`),
  ".commitlintrc",
  ...["json", "yml", "yaml", "js", "cjs", "mjs", "ts", "cts", "mts"].map((extension) => `.commitlintrc.${extension}`),
];

const MAX_REPORTED_OUTPUT = 2000;
const MIN_SUBJECTS_FOR_A_CONVENTION = 3;
const CONVENTIONAL_SHARE = 0.6;
const PLAIN_SHARE = 0.2;

const ENV_ASSIGNMENTS = String.raw`(?:\w+=\S*\s+)*`;
const GIT_OPTIONS = String.raw`(?:\s+-[cC]\s+\S+)*`;
const COMMIT_SEGMENT = new RegExp(String.raw`^\s*${ENV_ASSIGNMENTS}git${GIT_OPTIONS}\s+commit(?:\s|$)`);
const PR_CREATE_SEGMENT = new RegExp(String.raw`^\s*${ENV_ASSIGNMENTS}gh\s+pr\s+create(?:\s|$)`);
const T3_PR_WRITE = /^mcp__t3-code__pull_request_(?:create|update)$/;
const CONVENTIONAL_HEADER = /^[a-z]+(?:\([^()\s][^()]*\))?!?: \S/;
const LFS_POINTER_SIZE_LIMIT = 1024;
const REGULAR_FILE_ENTRY = /^100\d{3} blob [0-9a-f]+ +(\d+)\t([^]+)$/;
const GENERATED_SUBJECT = /^(?:Merge |Revert ")/;

export interface PullRequestFacts {
  number: number;
  title: string;
  assignees: number;
  labels: number;
  baseRefName: string;
}

export interface PullRequestContext {
  pullRequest: PullRequestFacts;
  repoHasLabels: boolean | null;
  usesConventionalCommits: boolean | null;
}

export function bashCommand(input: Record<string, unknown>): string | null {
  const toolInput = input.tool_input;
  if (input.tool_name !== "Bash" || typeof toolInput !== "object" || toolInput === null) {
    return null;
  }
  const command = (toolInput as Record<string, unknown>).command;
  return typeof command === "string" ? command : null;
}

export interface PrTarget {
  selector: string[];
}

export function createdOrEditedPr(input: Record<string, unknown>): PrTarget | null {
  const command = bashCommand(input);
  if (command !== null) {
    return isPrCreateCommand(command) ? { selector: [] } : null;
  }
  if (typeof input.tool_name !== "string" || !T3_PR_WRITE.test(input.tool_name)) {
    return null;
  }
  const toolInput = (input.tool_input ?? {}) as Record<string, unknown>;
  if (typeof toolInput.repository === "string" || typeof toolInput.environmentId === "string") {
    return null;
  }
  const selector = toolInput.number ?? toolInput.head;
  return { selector: selector === undefined ? [] : [String(selector)] };
}

function commandSegments(command: string): string[] {
  return command.split(/&&|\|\||[;|\n]/);
}

export function isCommitCommand(command: string): boolean {
  return commandSegments(command).some((segment) => COMMIT_SEGMENT.test(segment) && !segment.includes("--dry-run"));
}

export function isPrCreateCommand(command: string): boolean {
  return commandSegments(command).some((segment) => PR_CREATE_SEGMENT.test(segment));
}

export function packageJsonHasCommitlint(packageJson: string): boolean {
  try {
    const parsed: unknown = JSON.parse(packageJson);
    return typeof parsed === "object" && parsed !== null && "commitlint" in parsed;
  } catch {
    return false;
  }
}

export function isConventionalHeader(subject: string): boolean {
  return CONVENTIONAL_HEADER.test(subject);
}

export function usesConventionalCommits(subjects: readonly string[]): boolean | null {
  const written = subjects.map((subject) => subject.trim()).filter((subject) => subject && !GENERATED_SUBJECT.test(subject));
  if (written.length < MIN_SUBJECTS_FOR_A_CONVENTION) {
    return null;
  }
  const share = written.filter(isConventionalHeader).length / written.length;
  if (share >= CONVENTIONAL_SHARE) {
    return true;
  }
  return share <= PLAIN_SHARE ? false : null;
}

export function parsePullRequest(json: string): PullRequestFacts | null {
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (typeof parsed.number !== "number" || typeof parsed.title !== "string") {
      return null;
    }
    return {
      number: parsed.number,
      title: parsed.title,
      assignees: Array.isArray(parsed.assignees) ? parsed.assignees.length : 0,
      labels: Array.isArray(parsed.labels) ? parsed.labels.length : 0,
      baseRefName: typeof parsed.baseRefName === "string" ? parsed.baseRefName : "",
    };
  } catch {
    return null;
  }
}

export function parseLabelCount(json: string): number | null {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.length : null;
  } catch {
    return null;
  }
}

export function pullRequestProblems({ pullRequest, repoHasLabels, usesConventionalCommits }: PullRequestContext): string[] {
  const { number, title, assignees, labels } = pullRequest;
  const problems: string[] = [];
  if (assignees === 0) {
    problems.push(`No assignee: run \`gh pr edit ${number} --add-assignee @me\`, or assign the PR's author.`);
  }
  if (labels === 0 && repoHasLabels === true) {
    problems.push(`No labels, though the repo has some: pick from \`gh label list\` and run \`gh pr edit ${number} --add-label <name>\`.`);
  }
  if (usesConventionalCommits === true && !isConventionalHeader(title)) {
    problems.push(`The title "${title}" isn't a Conventional Commits header, which this repo's history uses.`);
  }
  if (usesConventionalCommits === false && isConventionalHeader(title)) {
    problems.push(`The title "${title}" has a Conventional Commits type, but this repo's history doesn't use them: write it in the log's style.`);
  }
  return problems;
}

export function pullRequestReport(number: number, problems: readonly string[]): string {
  return [
    `PR #${number} check (git-workflow):`,
    ...problems.map((problem) => `- ${problem}`),
    "Fix it with `gh pr edit`; git-workflow:open-pr §3–§5 has the rules.",
  ].join("\n");
}

export function commitlintReport(sha: string, output: string): string {
  return [
    `commitlint rejects the message of the new commit ${sha}:`,
    truncate(output.trim()),
    "Amend it with `git commit --amend` before pushing; git-workflow:commit §1 has the repo's rules.",
  ].join("\n");
}

export function lfsPaths(checkAttrOutput: string): string[] {
  const fields = checkAttrOutput.split("\0");
  return fields.filter((_, index) => index % 3 === 0 && fields[index + 2] === "lfs");
}

export function pathsStoredWhole(lsTreeOutput: string): string[] {
  return lsTreeOutput.split("\0").flatMap((entry) => {
    const [, size, path] = entry.match(REGULAR_FILE_ENTRY) ?? [];
    return path !== undefined && Number(size) >= LFS_POINTER_SIZE_LIMIT ? [path] : [];
  });
}

export function lfsReport(sha: string, paths: readonly string[]): string {
  return [
    `The new commit ${sha} stores files whole that .gitattributes assigns to Git LFS:`,
    truncate(paths.map((path) => `- ${path}`).join("\n")),
    "Repair this commit before pushing, because a fix in a later commit still pushes the whole file; git-workflow:manage-lfs §3 has the steps.",
  ].join("\n");
}

export function contextOutput(text: string): string {
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: text } });
}

function truncate(text: string): string {
  return text.length > MAX_REPORTED_OUTPUT ? `${text.slice(0, MAX_REPORTED_OUTPUT)}…` : text;
}
