import { BLOCK_TAGS, type HarnessApp } from "./apps.mts";
import type { GitInfo } from "./git-info.mts";
import type { ResolvedSkill } from "./skills.mts";

/** Each skill instruction names the use, then the skill. */
const SKILL_USES: ReadonlyArray<{ skill: string; use: string }> = [
  { skill: "git-workflow:conventional-commits", use: "For commit messages and splitting work into commits" },
  { skill: "git-workflow:commit-rules", use: "For checking this repository's commit conventions" },
  { skill: "git-workflow:pull-request", use: "For opening or editing pull requests" },
  { skill: "git-workflow:automerge", use: "When the user asks for work to be merged, not just proposed" },
  { skill: "git-workflow:branch-sync", use: "When the branch is behind its base" },
  { skill: "swift-ios:style-review", use: "When a change touches Swift code, before committing" },
];

export const HARNESS_SKILLS: readonly string[] = SKILL_USES.map(({ skill }) => skill);

export interface HarnessPromptInput {
  app: HarnessApp;
  cwd: string;
  git: GitInfo | null;
  skills: ReadonlyMap<string, ResolvedSkill>;
}

export function buildHarnessBlock({ app, cwd, git, skills }: HarnessPromptInput): string {
  const instructions = [
    app.workspaceLabel ? `You are working in ${app.workspaceLabel} at ${cwd}.` : `You are working in ${cwd}.`,
    ...(git ? gitInstructions(git, app) : []),
    ...skillInstructions(skills),
    "The .context directory in the workspace root is ignored by git.",
    "Use .context for notes, plans, and handoff files that other agents in this workspace can read.",
    "Approved plans are saved under .context/plans; read the newest one before continuing planned work.",
    `Save screenshots under .context and embed them in your reply with Markdown image syntax, for example ![Screenshot](<${cwd}/.context/shots/login/screenshot.png>).`,
    "Files the user attaches may be placed in .context, for example .context/pull-requests/<number>.md.",
    "When you create a git worktree yourself, put it in the main checkout's .context/worktrees/<branch-slug>.",
    "Do not write comments that describe code, including doc comments. Make the code describe itself: names that state intent, small well-named functions and constants, and types instead of explanations. Only tool directives are allowed: MARK:, TODO: or FIXME: with a reason, linter and compiler directives, license headers, and shebangs.",
    "Keep each change to what was asked: every changed line traces to the request, the code is the least that meets it, and anything else worth changing gets reported instead of changed.",
    ...app.extraInstructions,
    "If a message does not fit the current task, ask the user before acting on it.",
  ];
  return [`<${app.blockTag}>`, ...instructions, `</${app.blockTag}>`].join("\n");
}

/** Replaces any earlier harness block, then appends the new one. */
export function applyHarnessBlock(existing: string | undefined, block: string): string {
  const stripped = (existing ?? "").replace(makeBlockRegex(), "").trim();
  return [stripped, block].filter((part) => part.length > 0).join("\n\n");
}

function gitInstructions({ branch, isWorktree, isPlaceholderBranch, remote, base }: GitInfo, app: HarnessApp): string[] {
  const baseRef = `${remote}/${base}`;
  return [
    branchInstruction({ branch, isWorktree, isPlaceholderBranch, baseRef, appName: app.workspaceLabel ? appName(app) : null }),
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
  appName,
}: {
  branch: string | null;
  isWorktree: boolean;
  isPlaceholderBranch: boolean;
  baseRef: string;
  appName: string | null;
}): string {
  if (isWorktree && (isPlaceholderBranch || !branch)) {
    const renamer = appName ?? "the app";
    return `This workspace is a git worktree created from ${baseRef}. Its branch has a placeholder name that ${renamer} renames automatically.`;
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

/** "a Conductor workspace" -> "Conductor". */
function appName(app: HarnessApp): string {
  return (app.workspaceLabel ?? app.id).replace(/^an? /, "").replace(/ workspace$/, "");
}

/** Matches a block under any app's tag, so switching apps never leaves two blocks. */
function makeBlockRegex(): RegExp {
  const tags = BLOCK_TAGS.map(escapeRegExp).join("|");
  return new RegExp(`<(${tags})>[\\s\\S]*?</\\1>`, "g");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
