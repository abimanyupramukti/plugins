// SessionStart hook: adds the workspace harness block to the session and sets up .context/.
import { detectApp } from "../core/apps.mts";
import { ensureContextDir } from "../core/context-dir.mts";
import { readGitInfo } from "../core/git-info.mts";
import { buildHarnessBlock, HARNESS_SKILLS } from "../core/harness-prompt.mts";
import { resolveSkills } from "../core/skills.mts";
import { handledByApp, hookCwd, readHookInput, runHook } from "./hook-io.mts";

await runHook("session-start", async () => {
  const input = await readHookInput();
  if (handledByApp()) {
    return;
  }
  const cwd = hookCwd(input);
  const app = detectApp(process.env);

  await ensureContextDir(cwd).catch((error: unknown) => {
    console.error(`[workspace-harness] .context setup failed for ${cwd}: ${String(error)}`);
  });
  const [git, skills] = await Promise.all([
    readGitInfo(cwd, app.readWorktreeHints ? (gitDir) => app.readWorktreeHints!(gitDir, process.env) : undefined),
    resolveSkills(HARNESS_SKILLS),
  ]);
  const block = buildHarnessBlock({ app, cwd, git, skills });
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: block } }),
  );
});
