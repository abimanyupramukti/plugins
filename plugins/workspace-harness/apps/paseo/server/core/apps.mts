// Generated from plugins/workspace-harness/core by scripts/sync-core.mts. Edit the original.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type BaseRef, parseRemoteRef, type WorktreeHints } from "./git-info.mts";

export type Env = Readonly<Record<string, string | undefined>>;

/**
 * Set by an app integration that already put the block in the system prompt, such as the Paseo
 * plugin. The agent hooks stay quiet when it is present, so no session gets two blocks.
 */
export const INJECTED_BY_ENV = "WORKSPACE_HARNESS_INJECTED";

/**
 * An app that launches agents. Adding an app means adding an entry here; an app with its own UI
 * also gets an `apps/<id>/` folder for that integration.
 */
export interface HarnessApp {
  id: string;
  /** Names the workspace in the prompt, e.g. "a Paseo workspace". Null for a plain checkout. */
  workspaceLabel: string | null;
  /** The prompt block tag, following the app's own prompt conventions. */
  blockTag: string;
  detect(env: Env): boolean;
  /** Reads what the app recorded about this worktree, such as the base branch it was created from. */
  readWorktreeHints?(gitDir: string, env: Env): Promise<WorktreeHints>;
  /** Instructions that only make sense inside this app. */
  extraInstructions: readonly string[];
}

const paseo: HarnessApp = {
  id: "paseo",
  workspaceLabel: "a Paseo workspace",
  blockTag: "paseo_workspace_harness",
  detect: (env) => Boolean(env.PASEO_AGENT_ID),
  readWorktreeHints: readPaseoWorktreeHints,
  extraInstructions: ["Use the Paseo terminal tools to read output from dev servers and other running processes."],
};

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

const terminal: HarnessApp = {
  id: "terminal",
  workspaceLabel: null,
  blockTag: "workspace_harness",
  detect: () => true,
  extraInstructions: [],
};

/** Checked in order; `terminal` matches anything and stays last. */
export const HARNESS_APPS: readonly HarnessApp[] = [paseo, conductor, terminal];

export const BLOCK_TAGS: readonly string[] = [...new Set(HARNESS_APPS.map((app) => app.blockTag))];

export function detectApp(env: Env): HarnessApp {
  return HARNESS_APPS.find((app) => app.detect(env)) ?? terminal;
}

export function appById(id: string): HarnessApp {
  return HARNESS_APPS.find((app) => app.id === id) ?? terminal;
}

/**
 * Paseo records the base picked for each worktree in `<git-dir>/paseo/worktree.json`, and marks
 * a branch whose placeholder name it will replace. Any read or parse failure gives no hints.
 */
async function readPaseoWorktreeHints(gitDir: string): Promise<WorktreeHints> {
  const empty: WorktreeHints = { base: null, isPlaceholderBranch: false };
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(join(gitDir, "paseo", "worktree.json"), "utf8"));
  } catch {
    return empty;
  }
  if (!isRecord(parsed)) {
    return empty;
  }

  const autoName = parsed.firstAgentBranchAutoName;
  const isPlaceholderBranch = isRecord(autoName) && autoName.status === "pending";
  const baseRef = typeof parsed.baseRef === "string" ? parseRemoteRef(parsed.baseRef) : null;
  const baseRefName = typeof parsed.baseRefName === "string" ? parsed.baseRefName.trim() : "";
  const base: BaseRef | null = baseRef ?? (baseRefName ? { remote: "origin", base: baseRefName } : null);
  return { base, isPlaceholderBranch };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
