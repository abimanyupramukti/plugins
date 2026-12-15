export interface TaskState {
  calls: number;
  tracked: boolean;
}

const TRACKING_TOOL = "TaskCreate";
const FIRST_NUDGE_AT = 30;
const NUDGE_EVERY = 50;
const UNSAFE_FILE_CHARACTERS = /[^A-Za-z0-9_-]/g;
const MAX_FILE_STEM = 128;

export const UNTRACKED: TaskState = { calls: 0, tracked: false };

export function recordToolCall(state: TaskState, toolName: string): { state: TaskState; nudge: boolean } {
  if (toolName === TRACKING_TOOL) {
    return { state: { calls: 0, tracked: true }, nudge: false };
  }
  const calls = state.calls + 1;
  const nudge = !state.tracked && calls >= FIRST_NUDGE_AT && (calls - FIRST_NUDGE_AT) % NUDGE_EVERY === 0;
  return { state: { calls, tracked: state.tracked }, nudge };
}

export function parseTaskState(json: string): TaskState {
  try {
    const parsed = JSON.parse(json) as Partial<TaskState> | null;
    return Number.isSafeInteger(parsed?.calls) ? { calls: parsed!.calls!, tracked: parsed!.tracked === true } : UNTRACKED;
  } catch {
    return UNTRACKED;
  }
}

export function stateFileName(sessionId: string): string {
  return `${sessionId.replace(UNSAFE_FILE_CHARACTERS, "_").slice(0, MAX_FILE_STEM)}.json`;
}
