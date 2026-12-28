export type TranscriptEntry = Record<string, unknown>;

type ContentBlock = Record<string, unknown>;

const INTERACTIVE_ENTRYPOINTS: ReadonlySet<unknown> = new Set(["cli", "t3-code"]);
const QUESTION_TOOL = "AskUserQuestion";
const TEACHING_SKILL = /^learning:(?:teach|review)$/;
const LESSON_HELPERS: ReadonlySet<string> = new Set(["learning:show", "visuals:render", "dataviz"]);
const SESSION_COMMANDS: ReadonlySet<string> = new Set(["clear", "compact", "config", "context", "copy", "cost", "effort", "fast", "help", "model", "status", "usage"]);
const TYPED_SKILL = /<command-name>\/?([\w:-]+)<\/command-name>/;
const DECISION_LABEL = "**Decision:**";
const FENCE = /^\s*(`{3,}|~{3,})/;
const TRAILING_DECORATION = /[\s*_"'”’]+$/;
const EMPHASIS = /[*_]+/g;
const SENTENCE_BREAK = /(?<=[.!?])\s+/;
const CLAUSE_BREAK = /[,;:–—]\s+/;
const OPEN_CLAUSE = /^(?:(?:and|but|so|then)\s+)?(?:(?:what|how)(?!\s+about\b)|why|who|where|when\s+(?:is|are|was|were|do|does|did|will|would|can|could|should))\b/i;
const YES_NO_CLAUSE = /^(?:(?:and|but|so|then)\s+)?(?:is|are|was|were|do|does|did|will|would|can|could|shall|should|may|have|has)\b/i;
const ALTERNATIVES = /\bor\b/i;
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
  if (!isInteractiveSession(entries) || isTeaching(entries)) {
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

export function isTeaching(entries: readonly TranscriptEntry[]): boolean {
  const latest = entries.flatMap(startedSkills).findLast((skill) => !LESSON_HELPERS.has(skill));
  return latest !== undefined && TEACHING_SKILL.test(latest);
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
  const hasDecisionQuestion = lines.some((line) => line.trimStart().startsWith(DECISION_LABEL) && endsAsClosedQuestion(line));
  const lastParagraph = lines.join("\n").split(/\n\s*\n/).at(-1) ?? "";
  return hasDecisionQuestion || endsAsClosedQuestion(lastParagraph);
}

function startedSkills(entry: TranscriptEntry): string[] {
  if (entry.isSidechain) {
    return [];
  }
  if (entry.type === "user") {
    const typed = TYPED_SKILL.exec(userText(entry))?.[1];
    return typed && !SESSION_COMMANDS.has(typed) ? [typed] : [];
  }
  return assistantBlocks([entry]).flatMap((block) => {
    const skill = (block.input as { skill?: unknown } | null | undefined)?.skill;
    return block.type === "tool_use" && block.name === "Skill" && typeof skill === "string" ? [skill] : [];
  });
}

function userText(entry: TranscriptEntry): string {
  const content = messageContent(entry);
  return typeof content === "string" ? content : contentBlocks(entry).map((block) => (block.type === "text" ? String(block.text) : "")).join("\n");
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

function endsAsClosedQuestion(text: string): boolean {
  return endsAsQuestion(text) && !questionsIn(text).every(isOpenQuestion);
}

function questionsIn(text: string): string[] {
  return text.replace(EMPHASIS, "").trim().split(SENTENCE_BREAK).filter(endsAsQuestion);
}

function isOpenQuestion(sentence: string): boolean {
  const clauses = sentence.split(CLAUSE_BREAK);
  const offersAnswers = ALTERNATIVES.test(sentence) || clauses.some((clause) => YES_NO_CLAUSE.test(clause));
  return !offersAnswers && clauses.some((clause) => OPEN_CLAUSE.test(clause));
}

function endsAsQuestion(text: string): boolean {
  return text.replace(TRAILING_DECORATION, "").endsWith("?");
}
