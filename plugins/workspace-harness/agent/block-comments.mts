import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { type BannedComment, findBannedComments } from "../core/comments.mts";
import { type HookInput, hookCwd, readHookInput, runHook } from "./hook-io.mts";

const MAX_LINES_SHOWN = 8;

await runHook("block-comments", async () => {
  const input = await readHookInput();
  const banned = await bannedCommentsIn(input);
  if (banned.length === 0) {
    return;
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: denialReason(banned),
      },
    }),
  );
});

async function bannedCommentsIn(input: HookInput): Promise<BannedComment[]> {
  const toolInput = asRecord(input.tool_input);
  const filePath = stringField(toolInput, "file_path") ?? stringField(toolInput, "notebook_path");
  if (!filePath) {
    return [];
  }
  switch (input.tool_name) {
    case "Write":
      return findBannedComments(filePath, stringField(toolInput, "content") ?? "", await existingText(input, filePath));
    case "Edit":
      return findBannedComments(filePath, stringField(toolInput, "new_string") ?? "", stringField(toolInput, "old_string") ?? "");
    case "MultiEdit":
      return (Array.isArray(toolInput.edits) ? toolInput.edits : []).map(asRecord).flatMap((edit) =>
        findBannedComments(filePath, stringField(edit, "new_string") ?? "", stringField(edit, "old_string") ?? ""),
      );
    case "NotebookEdit":
      return stringField(toolInput, "cell_type") === "markdown"
        ? []
        : findBannedComments(filePath, stringField(toolInput, "new_source") ?? "");
    default:
      return [];
  }
}

function denialReason(banned: readonly BannedComment[]): string {
  const shown = banned.slice(0, MAX_LINES_SHOWN).map(({ line }) => `  ${line}`);
  const hidden = banned.length - shown.length;
  return [
    "Comments that describe code are not allowed. This edit adds:",
    ...shown,
    ...(hidden > 0 ? [`  …and ${hidden} more`] : []),
    "Remove them and make the code say it instead: rename variables, functions and types to state intent, extract a well-named function or constant for a non-obvious step, and use types or enums instead of explaining values.",
    "Only tool directives are allowed: MARK:, TODO:/FIXME: with a reason, linter and compiler directives (swiftlint:, eslint-, @ts-, noqa, …), license headers and shebangs.",
  ].join("\n");
}

async function existingText(input: HookInput, filePath: string): Promise<string> {
  const absolutePath = isAbsolute(filePath) ? filePath : join(hookCwd(input), filePath);
  return readFile(absolutePath, "utf8").catch(() => "");
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function stringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" ? value : null;
}
