import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { runGit } from "../core/git.mts";
import { parseTranscript, shouldAskViaTool } from "../core/prose-question.mts";
import { hookCwd, readHookInput, runHook } from "./hook-io.mts";

const AUTOMATE_STATE_FILE = ".context/migration-automate.json";
const REASON =
  "If this is a closed question (a yes/no or a choice), ask it with AskUserQuestion and options, and keep a one-line pointer in Decision. If only free text can answer it, finish without changes.";

await runHook("ask-via-tool", async () => {
  const input = await readHookInput();
  if (input.stop_hook_active === true || typeof input.transcript_path !== "string") {
    return;
  }
  if (await isMigrationAutomating(hookCwd(input))) {
    return;
  }
  const entries = parseTranscript(await readFile(input.transcript_path, "utf8"));
  if (shouldAskViaTool(entries, input.last_assistant_message)) {
    process.stdout.write(JSON.stringify({ decision: "block", reason: REASON }));
  }
});

async function isMigrationAutomating(cwd: string): Promise<boolean> {
  const root = (await runGit(cwd, ["rev-parse", "--show-toplevel"])) || cwd;
  const state = await readFile(join(root, AUTOMATE_STATE_FILE), "utf8").catch(() => null);
  return state !== null && !hasHardStop(state);
}

function hasHardStop(state: string): boolean {
  try {
    return Boolean((JSON.parse(state) as { hardStop?: unknown } | null)?.hardStop);
  } catch {
    return false;
  }
}
