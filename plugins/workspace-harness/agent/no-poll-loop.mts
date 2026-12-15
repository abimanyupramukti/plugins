import { hasForegroundPolling } from "../core/poll-loop.mts";
import { readHookInput, runHook } from "./hook-io.mts";

const REASON =
  "Don't wait with sleep in a foreground command. Use Monitor with an until-loop to wait on a condition, or run the same command with run_in_background: true. For CI, use the app's own PR watch tool when it has one, otherwise run `gh run watch` or `gh pr checks --watch` in the background.";

await runHook("no-poll-loop", async () => {
  const input = await readHookInput();
  const { command, run_in_background: inBackground } = (input.tool_input ?? {}) as Record<string, unknown>;
  if (input.tool_name !== "Bash" || inBackground === true || typeof command !== "string") {
    return;
  }
  if (hasForegroundPolling(command)) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: REASON },
      }),
    );
  }
});
