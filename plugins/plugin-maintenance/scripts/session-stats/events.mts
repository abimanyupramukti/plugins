export type LimitKind = "fiveHour" | "weekly" | "session" | "other";

export type ToolCall =
  | { tool: "skill"; name: string }
  | { tool: "shell"; command: string; background: boolean }
  | { tool: "workflow"; script: string | null }
  | { tool: "askUser" }
  | { tool: "taskCreate" }
  | { tool: "monitor" }
  | { tool: "other" };

export type Reply = {
  kind: "reply";
  messageId: string;
  model: string;
  outputTokens: number;
  effort: string | null;
  text: string;
  endsTurn: boolean;
};

export type EventBody =
  | { kind: "activity"; interactive: boolean; harnessVersion: string | null }
  | { kind: "prompt" }
  | { kind: "skillCommand"; id: string; name: string }
  | { kind: "toolCall"; id: string; call: ToolCall }
  | { kind: "limitHit"; id: string; limit: LimitKind }
  | Reply;

export type TranscriptEvent = (EventBody & { at: number }) | { kind: "malformed" };

export type Transcript = {
  path: string;
  sessionId: string;
  isSubagent: boolean;
};

export interface TranscriptReader {
  transcripts(root: string, modifiedSince: number): AsyncIterable<Transcript>;
  events(transcript: Transcript): AsyncIterable<TranscriptEvent>;
}
