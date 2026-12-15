export type TranscriptEntry = Record<string, unknown>;

type ContentBlock = Record<string, unknown>;

const INTERACTIVE_ENTRYPOINTS: ReadonlySet<unknown> = new Set(["cli", "t3-code"]);
const QUESTION_TOOL = "AskUserQuestion";
const DECISION_LABEL = "**Decision:**";
const FENCE = /^\s*(`{3,}|~{3,})/;
const TRAILING_DECORATION = /[\s*_"'”’]+$/;
const HORIZONTAL_RULE = /^(-{3,}|\*{3,}|_{3,})$/;

export function parseTranscript(jsonl: string): TranscriptEntry[] {
  return jsonl.split("\n").flatMap((line) => {
    try {
      const entry: unknown = JSON.parse(line);
      return typeof entry === "object" && entry !== null ? [entry as TranscriptEntry] : [];
    } catch {
      return [];
    }
  });
}

export function shouldAskViaTool(entries: readonly TranscriptEntry[], lastAssistantMessage?: unknown): boolean {
  if (!isInteractiveSession(entries)) {
    return false;
  }
  const turn = lastTurn(entries);
  if (usedQuestionTool(turn)) {
    return false;
  }
  return asksInProse(typeof lastAssistantMessage === "string" && lastAssistantMessage ? lastAssistantMessage : lastAssistantText(turn));
}

export function isInteractiveSession(entries: readonly TranscriptEntry[]): boolean {
  const latest = entries.findLast((entry) => typeof entry.entrypoint === "string");
  return INTERACTIVE_ENTRYPOINTS.has(latest?.entrypoint);
}

export function lastTurn(entries: readonly TranscriptEntry[]): TranscriptEntry[] {
  return entries.slice(entries.findLastIndex(isUserMessage) + 1);
}

export function lastAssistantText(turn: readonly TranscriptEntry[]): string {
  const texts = assistantBlocks(turn).flatMap((block) => (block.type === "text" && typeof block.text === "string" ? [block.text] : []));
  return texts.at(-1) ?? "";
}

export function asksInProse(message: string): boolean {
  const lines = withoutTrailingTable(withoutFencedBlocks(message.split("\n")));
  const hasDecisionQuestion = lines.some((line) => line.trimStart().startsWith(DECISION_LABEL) && endsAsQuestion(line));
  const lastParagraph = lines.join("\n").split(/\n\s*\n/).at(-1) ?? "";
  return hasDecisionQuestion || endsAsQuestion(lastParagraph);
}

function usedQuestionTool(turn: readonly TranscriptEntry[]): boolean {
  return assistantBlocks(turn).some((block) => block.type === "tool_use" && block.name === QUESTION_TOOL);
}

function isUserMessage(entry: TranscriptEntry): boolean {
  if (entry.type !== "user" || entry.isMeta || entry.isSidechain) {
    return false;
  }
  const content = messageContent(entry);
  return typeof content === "string" || contentBlocks(entry).some((block) => block.type !== "tool_result");
}

function assistantBlocks(turn: readonly TranscriptEntry[]): ContentBlock[] {
  return turn.filter((entry) => entry.type === "assistant" && !entry.isSidechain).flatMap(contentBlocks);
}

function messageContent(entry: TranscriptEntry): unknown {
  return (entry.message as { content?: unknown } | null | undefined)?.content;
}

function contentBlocks(entry: TranscriptEntry): ContentBlock[] {
  const content = messageContent(entry);
  return Array.isArray(content) ? content.filter((block): block is ContentBlock => typeof block === "object" && block !== null) : [];
}

function withoutFencedBlocks(lines: readonly string[]): string[] {
  const prose: string[] = [];
  let openFence = "";
  for (const line of lines) {
    const fence = FENCE.exec(line)?.[1] ?? "";
    if (!openFence && fence) {
      openFence = fence;
    } else if (!openFence) {
      prose.push(line);
    } else if (fence.startsWith(openFence) && line.trim() === fence) {
      openFence = "";
      prose.push("");
    }
  }
  return prose;
}

function withoutTrailingTable(lines: readonly string[]): string[] {
  const kept = [...lines];
  dropTrailing(kept, (line) => line === "");
  dropTrailing(kept, (line) => line.startsWith("|"));
  dropTrailing(kept, (line) => line === "" || HORIZONTAL_RULE.test(line));
  return kept;
}

function dropTrailing(lines: string[], matches: (trimmedLine: string) => boolean): void {
  while (lines.length > 0 && matches((lines.at(-1) ?? "").trim())) {
    lines.pop();
  }
}

function endsAsQuestion(text: string): boolean {
  return text.replace(TRAILING_DECORATION, "").endsWith("?");
}
