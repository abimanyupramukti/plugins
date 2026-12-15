import type { WorktreeHints } from "./git-info.mts";

export type Env = Readonly<Record<string, string | undefined>>;

/**
 * An app that launches agents. Adding an app means adding an entry here.
 */
export interface HarnessApp {
  id: string;
  /** Names the workspace in the prompt, e.g. "a Conductor workspace". Null for a plain checkout. */
  workspaceLabel: string | null;
  /** The prompt block tag, following the app's own prompt conventions. */
  blockTag: string;
  detect(env: Env): boolean;
  /** Reads what the app recorded about this worktree, such as the base branch it was created from. */
  readWorktreeHints?(gitDir: string, env: Env): Promise<WorktreeHints>;
  /** Instructions that only make sense inside this app. */
  extraInstructions: readonly string[];
}

const conductor: HarnessApp = {
  id: "conductor",
  workspaceLabel: "a Conductor workspace",
  blockTag: "workspace_harness",
  detect: (env) => Boolean(env.CONDUCTOR_SESSION_ID || env.CONDUCTOR_WORKSPACE_PATH),
  // Conductor passes the workspace's target branch when it knows it.
  readWorktreeHints: async (_gitDir, env) => {
    const target = env.CONDUCTOR_INTERNAL_TARGET_BRANCH?.trim();
    return { base: target ? { remote: "origin", base: target } : null, isPlaceholderBranch: false };
  },
  extraInstructions: [],
};

const t3Code: HarnessApp = {
  id: "t3-code",
  workspaceLabel: "a T3 Code workspace",
  blockTag: "workspace_harness",
  detect: (env) => Boolean(env.T3CODE_THREAD_ID),
  extraInstructions: ["This session runs in T3 Code: where the agent-usage rules list a T3 Code tool, use it."],
};

const terminal: HarnessApp = {
  id: "terminal",
  workspaceLabel: null,
  blockTag: "workspace_harness",
  detect: () => true,
  extraInstructions: [],
};

/** Checked in order; `terminal` matches anything and stays last. */
export const HARNESS_APPS: readonly HarnessApp[] = [conductor, t3Code, terminal];

export const BLOCK_TAGS: readonly string[] = [...new Set(HARNESS_APPS.map((app) => app.blockTag))];

export function detectApp(env: Env): HarnessApp {
  return HARNESS_APPS.find((app) => app.detect(env)) ?? terminal;
}

