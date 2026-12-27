import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTaskState, recordToolCall, stateFileName, type TaskState, UNTRACKED } from "../core/task-nudge.mts";
import { readHookInput, runHook } from "./hook-io.mts";

const STATE_DIRECTORY = join(tmpdir(), "workspace-harness-task-nudge");
const NUDGE = "If this work has 3 or more steps, create tasks with TaskCreate. Every status update then gives done/total from the task list, the current step and the time left.";

await runHook("task-nudge", async () => {
  const { session_id: sessionId, tool_name: toolName, agent_id: subagentId } = await readHookInput();
  if (subagentId || typeof sessionId !== "string" || !sessionId || typeof toolName !== "string") {
    return;
  }
  const path = join(STATE_DIRECTORY, stateFileName(sessionId));
  const { state, nudge } = recordToolCall(await readState(path), toolName);
  await writeState(path, state);
  if (nudge) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: NUDGE } }));
  }
});

async function readState(path: string): Promise<TaskState> {
  return readFile(path, "utf8").then(parseTaskState, () => UNTRACKED);
}

async function writeState(path: string, state: TaskState): Promise<void> {
  await mkdir(STATE_DIRECTORY, { recursive: true });
  const partial = `${path}.${process.pid}.tmp`;
  await writeFile(partial, JSON.stringify(state));
  await rename(partial, path);
}
