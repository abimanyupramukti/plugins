import type { PluginServerContext } from "@getpaseo/plugin/server";
import { workspaceProgress } from "./shared/progress";
import { ensureContextDir } from "./server/context-dir";
import { readGitInfo } from "./server/git-info";
import { applyHarnessBlock, buildHarnessBlock, HARNESS_SKILLS } from "./server/harness-prompt";
import { PlanRecorder } from "./server/plans";
import { readWorkspaceProgress } from "./server/progress";
import { resolveSkills } from "./server/skills";

export default function contribute(server: PluginServerContext) {
  const plans = new PlanRecorder();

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
      const [git, skills] = await Promise.all([readGitInfo(config.cwd), resolveSkills(HARNESS_SKILLS)]);
      const block = buildHarnessBlock({ cwd: config.cwd, git, skills });
      return {
        ...request,
        config: { ...config, systemPrompt: applyHarnessBlock(config.systemPrompt, block) },
      };
    } catch (error) {
      console.error(`[workspace-harness] prompt injection failed for ${config.cwd}`, error);
      return undefined;
    }
  });

  // Claude Code leaves its task tools off in SDK sessions; the progress panel reads their output.
  server.before("agent.session_open", ({ request }) => {
    if (!isClaudeProvider(request.provider) || request.env[CLAUDE_TODO_TOOLS_ENV] !== undefined) {
      return undefined;
    }
    return { ...request, env: { ...request.env, [CLAUDE_TODO_TOOLS_ENV]: "1" } };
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

  return () => {};
}

const CLAUDE_TODO_TOOLS_ENV = "CLAUDE_CODE_ENABLE_TODO_TOOLS";

function isClaudeProvider(provider: string): boolean {
  return provider === "claude" || provider.startsWith("claude/");
}
