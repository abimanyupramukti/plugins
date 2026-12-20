import type { DocumentKind } from "./document.mts";

export const DEFAULT_EMOJIS: Record<DocumentKind | "plan", string> = {
  plan: "📋",
  lesson: "🎓",
  reference: "📖",
  index: "🗺️",
  evidence: "🔍",
  decision: "⚖️",
  note: "📝",
};

const EMOJI_CHARACTER = /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|\u20E3/u;
const GRAPHEMES = new Intl.Segmenter("en", { granularity: "grapheme" });

export function isSingleEmoji(text: string): boolean {
  return EMOJI_CHARACTER.test(text) && [...GRAPHEMES.segment(text)].length === 1;
}
