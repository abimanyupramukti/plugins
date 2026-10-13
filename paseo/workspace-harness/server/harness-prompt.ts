import type { GitInfo } from "./git-info";
import type { ResolvedSkill } from "./skills";

const BLOCK_START = "<paseo_workspace_harness>";
const BLOCK_END = "</paseo_workspace_harness>";

/** Each skill instruction names the use, then the skill. */
const SKILL_USES: ReadonlyArray<{ skill: string; use: string }> = [
  { skill: "git-workflow:conventional-commits", use: "For commit messages and splitting work into commits" },
  { skill: "git-workflow:commit-rules", use: "For checking this repository's commit conventions" },
  { skill: "git-workflow:pull-request", use: "For opening or editing pull requests" },
  { skill: "git-workflow:branch-sync", use: "When the branch is behind its base" },
  { skill: "swift-ios:style-review", use: "When a change touches Swift code, before committing" },
];

export const HARNESS_SKILLS: readonly string[] = SKILL_USES.map(({ skill }) => skill);

export interface HarnessPromptInput {
  cwd: string;
  git: GitInfo | null;
  skills: ReadonlyMap<string, ResolvedSkill>;
}

export function buildHarnessBlock({ cwd, git, skills }: HarnessPromptInput): string {
  const instructions = [
    `You are working in a Paseo workspace at ${cwd}.`,
    ...(git ? gitInstructions(git) : []),
    ...skillInstructions(skills),
    "The .context directory in the workspace root is ignored by git.",
    "Use .context for notes, plans, and handoff files that other agents in this workspace can read.",
    "Approved plans are saved under .context/plans; read the newest one before continuing planned work.",
    `Save screenshots under .context and embed them in your reply with Markdown image syntax, for example ![Screenshot](<${cwd}/.context/screenshot.png>).`,
    "Files the user attaches may be placed in .context, for example .context/pull-requests/<number>.md.",
    "Use the Paseo terminal tools to read output from dev servers and other running processes.",
    "If a message does not fit the current task, ask the user before acting on it.",
  ];
  return [BLOCK_START, ...instructions, BLOCK_END].join("\n");
}

/** Replaces any earlier harness block, then appends the new one. */
export function applyHarnessBlock(existing: string | undefined, block: string): string {
  const stripped = (existing ?? "").replace(makeBlockRegex(), "").trim();
  return [stripped, block].filter((part) => part.length > 0).join("\n\n");
}

function gitInstructions({ branch, isWorktree, isPlaceholderBranch, remote, base }: GitInfo): string[] {
  const baseRef = `${remote}/${base}`;
  return [
    branchInstruction({ branch, isWorktree, isPlaceholderBranch, baseRef }),
    `Compare your changes against the base branch with \`git diff ${baseRef}...HEAD\`.`,
    `Open pull requests against the base branch with \`gh pr create --base ${base}\`.`,
    "Do not rename the current branch unless the user asks.",
  ];
}

function branchInstruction({
  branch,
  isWorktree,
  isPlaceholderBranch,
  baseRef,
}: {
  branch: string | null;
  isWorktree: boolean;
  isPlaceholderBranch: boolean;
  baseRef: string;
}): string {
  if (isWorktree && (isPlaceholderBranch || !branch)) {
    return `This workspace is a git worktree created from ${baseRef}. Its branch has a placeholder name that Paseo renames automatically.`;
  }
  if (isWorktree) {
    return `This workspace is a git worktree on branch ${branch}, created from ${baseRef}.`;
  }
  return branch
    ? `This workspace is a local checkout on branch ${branch}.`
    : "This workspace is a local checkout with a detached HEAD.";
}

function skillInstructions(skills: ReadonlyMap<string, ResolvedSkill>): string[] {
  const lines = SKILL_USES.flatMap(({ skill, use }) => {
    const resolved = skills.get(skill);
    return resolved ? [`${use}, follow the ${skill} skill at ${resolved.path}.`] : [];
  });
  if (lines.length === 0) {
    return [];
  }
  return [
    "Load each skill below by name if your tools support skills; otherwise read its SKILL.md at the given path and follow it.",
    ...lines,
  ];
}

function makeBlockRegex(): RegExp {
  return new RegExp(`${escapeRegExp(BLOCK_START)}[\\s\\S]*?${escapeRegExp(BLOCK_END)}`, "g");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
