import { highlightCode, isLanguageSupported } from "@getpaseo/highlight";
import type { ChangedFile } from "../shared/changes";

type LineHighlights = NonNullable<ChangedFile["highlights"]>;

/**
 * Highlights the code on each patch line with Paseo's own highlighter. The old and new sides are
 * rebuilt from the hunks and highlighted as whole documents, so multi-line strings and comments
 * keep their context, as in Paseo's Diff tab. Lines outside hunks get null.
 */
export function highlightPatch(patch: string[], path: string): LineHighlights | null {
  if (!isLanguageSupported(path)) {
    return null;
  }
  const oldCode: string[] = [];
  const newCode: string[] = [];
  let inHunk = false;
  const positions = patch.map((line) => {
    if (line.startsWith("@@")) {
      inHunk = true;
      return null;
    }
    if (!inHunk || line.startsWith("\\")) {
      return null;
    }
    const code = line.slice(1);
    if (line.startsWith("+")) {
      newCode.push(code);
      return { side: "new" as const, index: newCode.length - 1 };
    }
    if (line.startsWith("-")) {
      oldCode.push(code);
      return { side: "old" as const, index: oldCode.length - 1 };
    }
    oldCode.push(code);
    newCode.push(code);
    return { side: "new" as const, index: newCode.length - 1 };
  });
  const oldTokens = oldCode.length > 0 ? highlightCode(oldCode.join("\n"), path) : [];
  const newTokens = newCode.length > 0 ? highlightCode(newCode.join("\n"), path) : [];
  return positions.map((position) => {
    if (position === null) {
      return null;
    }
    const tokens = (position.side === "old" ? oldTokens : newTokens)[position.index] ?? [];
    return tokens.map((token): [string, string | null] => [token.text, token.style]);
  });
}
