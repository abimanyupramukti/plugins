// SessionStart hook: adds the workspace harness block to the session and sets up .context/.
import { detectApp } from "../core/apps.mts";
import { ensureContextDir, findWorkspaceRoot } from "../core/context-dir.mts";
import { readGitInfo } from "../core/git-info.mts";
import { buildHarnessBlock, HARNESS_SKILLS } from "../core/harness-prompt.mts";
import { resolveSkills } from "../core/skills.mts";
import { hookCwd, readHookInput, runHook } from "./hook-io.mts";

await runHook("session-start", async () => {
  const input = await readHookInput();
  const cwd = hookCwd(input);
  const app = detectApp(process.env);
  const workspaceRoot = await findWorkspaceRoot(cwd);

  await ensureContextDir(workspaceRoot).catch((error: unknown) => {
    console.error(`[workspace-harness] .context setup failed for ${workspaceRoot}: ${String(error)}`);
  });
  const [git, skills] = await Promise.all([
    readGitInfo(cwd, app.readWorktreeHints ? (gitDir) => app.readWorktreeHints!(gitDir, process.env) : undefined),
    resolveSkills(HARNESS_SKILLS),
  ]);
  const block = buildHarnessBlock({ app, cwd, workspaceRoot, git, skills });
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: block } }),
  );
});
