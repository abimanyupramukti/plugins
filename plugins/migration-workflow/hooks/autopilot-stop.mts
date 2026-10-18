// Stop hook: keeps a migration-autopilot session going until its scope is done.
// Hooks must never break a session, so every path exits 0 and anything unexpected allows the stop.
import { MAX_IDLE, readState, statePath, writeState } from "../skills/autopilot/scripts/state-file.mts";

try {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  const input: Record<string, unknown> = raw ? JSON.parse(raw) : {};
  const cwd = typeof input.cwd === "string" && input.cwd ? input.cwd : (process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
  const path = statePath(cwd);
  const state = readState(path);

  if (state && !state.hardStop) {
    if (state.progress === state.lastProgress) {
      state.idle += 1;
    } else {
      state.idle = 0;
      state.lastProgress = state.progress;
    }
    if (state.idle >= MAX_IDLE) {
      state.hardStop = `no progress after ${MAX_IDLE} continuations`;
      writeState(path, state);
    } else {
      writeState(path, state);
      const scope = `${state.scope} ${state.target}`.trim();
      const next = state.next || "the step recorded in the Autopilot log";
      console.log(JSON.stringify({
        decision: "block",
        reason: `Migration autopilot is on (scope: ${scope}). Read the migration-workflow:autopilot skill, run its state.mts show, then continue from: ${next}. If the scope is done, run state.mts off; if a hard stop applies, run state.mts hard-stop.`,
      }));
    }
  }
} catch (error) {
  console.error(`[migration-workflow] autopilot-stop failed: ${error instanceof Error ? error.message : String(error)}`);
}
process.exit(0);
