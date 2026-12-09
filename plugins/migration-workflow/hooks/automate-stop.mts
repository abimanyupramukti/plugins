import { MAX_IDLE, readState, statePath, writeState } from "../skills/automate/scripts/state-file.mts";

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
      const next = state.next || "the step recorded in the Automation log";
      console.log(JSON.stringify({
        decision: "block",
        reason: `Migration automate is on (scope: ${scope}). Read the migration-workflow:automate skill, run its state.mts show, then continue from: ${next}. If the scope is done, run state.mts off; if a hard stop applies, run state.mts hard-stop. Continuations in a row with no recorded progress: ${state.idle} of ${MAX_IDLE}; at ${MAX_IDLE} this hook stops blocking and automation ends with a hard stop.`,
      }));
    }
  }
} catch (error) {
  console.error(`[migration-workflow] automate-stop failed: ${error instanceof Error ? error.message : String(error)}`);
}
process.exit(0);
