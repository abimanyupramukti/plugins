import type { PluginServerContext } from "@getpaseo/plugin/server";
import { appById, INJECTED_BY_ENV } from "./server/core/apps.mts";
import { ensureContextDir } from "./server/core/context-dir.mts";
import { readGitInfo, type ReadWorktreeHints } from "./server/core/git-info.mts";
import { applyHarnessBlock, buildHarnessBlock, HARNESS_SKILLS } from "./server/core/harness-prompt.mts";
import { resolveSkills } from "./server/core/skills.mts";
import { appearance } from "./shared/appearance";
import { workspaceChanges } from "./shared/changes";
import { nudgeAgent, workspaceProgress } from "./shared/progress";
import { sendReview } from "./shared/review";
import { readChanges, recordTurnEnd, recordTurnStart } from "./server/changes";
import { PlanRecorder } from "./server/plans";
import { nudgeAgent as sendNudge, readWorkspaceProgress } from "./server/progress";
import { deliverReview } from "./server/review";
import { forceDeleteArchivedBranch, listWorktrees, removeArchivedLeftovers } from "./server/worktrees";
import { cleanArchivedWorktrees, deleteArchivedBranch, repositoryWorktrees } from "./shared/worktrees";

const app = appById("paseo");
const readHints: ReadWorktreeHints = (gitDir) =>
  app.readWorktreeHints?.(gitDir, {}) ?? Promise.resolve({ base: null, isPlaceholderBranch: false });

export default function contribute(server: PluginServerContext) {
  const plans = new PlanRecorder();
  server.registerSettings(appearance);

  server.on("workspace.created", async ({ workspace }) => {
    try {
      await ensureContextDir(workspace.cwd);
    } catch (error) {
      console.error(`[workspace-harness] .context setup failed for ${workspace.cwd}`, error);
    }
  });

  // A harness failure must never block agent creation, so every error keeps the request unchanged.
  server.before("agent.create", async ({ request }) => {
    const { config } = request;
    if (config.internal) {
      return undefined;
    }
    try {
      await ensureContextDir(config.cwd).catch((error: unknown) => {
        console.error(`[workspace-harness] .context setup failed for ${config.cwd}`, error);
      });
      const [git, skills] = await Promise.all([
        readGitInfo(config.cwd, readHints),
        resolveSkills(HARNESS_SKILLS),
      ]);
      const block = buildHarnessBlock({ app, cwd: config.cwd, git, skills });
      return {
        ...request,
        config: { ...config, systemPrompt: applyHarnessBlock(config.systemPrompt, block) },
      };
    } catch (error) {
      console.error(`[workspace-harness] prompt injection failed for ${config.cwd}`, error);
      return undefined;
    }
  });

  server.before("agent.session_open", ({ request }) => {
    const env: Record<string, string> = { ...request.env, [INJECTED_BY_ENV]: app.id };
    // Claude Code leaves its task tools off in SDK sessions; the progress panel reads their output.
    if (isClaudeProvider(request.provider) && env[CLAUDE_TODO_TOOLS_ENV] === undefined) {
      env[CLAUDE_TODO_TOOLS_ENV] = "1";
    }
    return { ...request, env };
  });

  // Paseo's internal helper agents have no workspace and must not move the turn snapshots.
  server.on("agent.turn_started", async ({ agent }) => {
    if (agent.workspaceId !== null) {
      await recordTurnStart(agent.cwd);
    }
  });

  server.on("agent.turn_ended", async ({ agent }) => {
    if (agent.workspaceId !== null) {
      await recordTurnEnd(agent.cwd);
    }
  });

  server.on("agent.permission_requested", (event) => {
    plans.onRequested(event);
  });

  server.on("agent.permission_resolved", async (event) => {
    try {
      await plans.onResolved(event);
    } catch (error) {
      console.error(`[workspace-harness] saving plan failed for ${event.agent.cwd}`, error);
    }
  });

  server.handle(workspaceProgress, (input, { paseo }) => readWorkspaceProgress(paseo, input));
  server.handle(nudgeAgent, (input, { paseo }) => sendNudge(paseo, input));
  server.handle(repositoryWorktrees, (input, { paseo }) => listWorktrees(paseo, input));
  server.handle(cleanArchivedWorktrees, (input, { paseo }) => removeArchivedLeftovers(paseo, input));
  server.handle(deleteArchivedBranch, (input, { paseo }) => forceDeleteArchivedBranch(paseo, input));
  server.handle(workspaceChanges, (input) => readChanges(input, readHints));
  server.handle(sendReview, (input, { paseo }) => deliverReview(paseo, input));

  return () => {};
}

const CLAUDE_TODO_TOOLS_ENV = "CLAUDE_CODE_ENABLE_TODO_TOOLS";

function isClaudeProvider(provider: string): boolean {
  return provider === "claude" || provider.startsWith("claude/");
}
