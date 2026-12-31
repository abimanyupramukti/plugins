import { canWaitOverAMinute, hasForegroundPolling } from "../core/poll-loop.mts";
import { readHookInput, runHook } from "./hook-io.mts";

const SHORT_TIMEOUT_MS = 60_000;
const POLLING_REASON =
  "Don't wait with sleep in a foreground command. Use Monitor with an until-loop to wait on a condition, or run the same command with run_in_background: true. For CI, use the app's own PR watch tool when it has one, otherwise run `gh run watch` or `gh pr checks --watch` in the background.";

const LONG_WAIT_REASON =
  "This foreground wait can hold the session for more than a minute. Run it with run_in_background: true and carry on, or end your turn until it reports back. For a wait of a minute or less, limit it, such as `for i in $(seq 30); do <check> && break; sleep 1; done`, or set the call's timeout to 60000 or less.";

await runHook("no-poll-loop", async () => {
  const input = await readHookInput();
  const { command, timeout, run_in_background: inBackground } = (input.tool_input ?? {}) as Record<string, unknown>;
  if (input.tool_name !== "Bash" || inBackground === true || typeof command !== "string") {
    return;
  }
  const isSubagent = Boolean(input.agent_id);
  const hasShortTimeout = typeof timeout === "number" && timeout <= SHORT_TIMEOUT_MS;
  if (hasForegroundPolling(command)) {
    deny(POLLING_REASON);
  } else if (!isSubagent && !hasShortTimeout && canWaitOverAMinute(command)) {
    deny(LONG_WAIT_REASON);
  }
});

function deny(reason: string) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason },
    }),
  );
}
