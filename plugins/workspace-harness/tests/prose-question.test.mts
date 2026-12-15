import assert from "node:assert/strict";
import { test } from "node:test";
import { asksInProse, lastAssistantText, lastTurn, parseTranscript, shouldAskViaTool, type TranscriptEntry } from "../core/prose-question.mts";

const table = "| | Original | Fix | Why |\n|---|---|---|---|\n| Grammar | `a` | `b` | alasan |";

const messages: ReadonlyArray<readonly [string, string, boolean]> = [
  ["closing question", "I fixed it.\n\nShould I push?", true],
  ["question in bold", "Done.\n\n**Should I push?**", true],
  ["quoted question", 'Done.\n\nShall I send "go?"', true],
  ["Decision question above the body", "**Done.**\n\n**Decision:** push now?\n\n---\n\nDetails here.", true],
  ["question before a coaching table", `Should I push?\n\n${table}`, true],
  ["question before a rule and a table", `Should I push?\n\n---\n\n${table}`, true],
  ["plain statement", "I pushed the branch.", false],
  ["question earlier in the message", "Why did it fail? The cache was stale.\n\nI cleared it.", false],
  ["Decision statement", "**Decision:** tell me the branch name.\n\nDetails.", false],
  ["question only inside a fence", "The prompt reads:\n\n```\nContinue?\n```", false],
  ["question only inside an unclosed fence", "Output:\n\n~~~text\nOverwrite?", false],
  ["Decision line inside a fence", "Template:\n\n```md\n**Decision:** merge?\n```\n\nThat is all.", false],
  ["question only inside the trailing table", "Done.\n\n| Open point |\n|---|\n| Why?", false],
  ["empty message", "", false],
];

for (const [name, message, expected] of messages) {
  test(`${expected ? "flags" : "passes"} ${name}`, () => {
    assert.equal(asksInProse(message), expected);
  });
}

const user = (content: unknown, extra: TranscriptEntry = {}): TranscriptEntry => ({ type: "user", entrypoint: "cli", message: { content }, ...extra });
const assistant = (...content: unknown[]): TranscriptEntry => ({ type: "assistant", entrypoint: "cli", message: { content } });
const text = (value: string) => ({ type: "text", text: value });
const askTool = { type: "tool_use", name: "AskUserQuestion", input: {} };
const toolResult = [{ type: "tool_result", content: "ok" }];

const transcripts: ReadonlyArray<readonly [string, TranscriptEntry[], boolean]> = [
  ["a prose question", [user("go"), assistant(text("Push it?"))], true],
  ["a turn that used the question tool", [user("go"), assistant(askTool), user(toolResult), assistant(text("Push it?"))], false],
  ["a question tool used only in an earlier turn", [user("go"), assistant(askTool), user("next"), assistant(text("Push it?"))], true],
  ["a meta entry between tool and answer", [user("go"), assistant(askTool), user("note", { isMeta: true }), assistant(text("Push it?"))], false],
  ["a t3-code session", [user("go", { entrypoint: "t3-code" }), { ...assistant(text("Push it?")), entrypoint: "t3-code" }], true],
  ["a headless session", [user("go", { entrypoint: "sdk-cli" }), { ...assistant(text("Push it?")), entrypoint: "sdk-cli" }], false],
  ["a session without an entrypoint", [{ type: "assistant", message: { content: [text("Push it?")] } }], false],
];

for (const [name, entries, expected] of transcripts) {
  test(`${expected ? "asks for the tool after" : "stays quiet after"} ${name}`, () => {
    assert.equal(shouldAskViaTool(entries), expected);
  });
}

test("prefers the last assistant message from the event", () => {
  assert.equal(shouldAskViaTool([user("go"), assistant(text("Done."))], "Push it?"), true);
  assert.equal(shouldAskViaTool([user("go"), assistant(text("Push it?"))], "Done."), false);
});

test("reads the last text of the last turn and skips broken lines", () => {
  const jsonl = [JSON.stringify(user("go")), "{broken", JSON.stringify(assistant(text("one"))), JSON.stringify(assistant(text("two")))].join("\n");
  assert.equal(lastAssistantText(lastTurn(parseTranscript(jsonl))), "two");
});
