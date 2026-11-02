// Generated from plugins/workspace-harness/core by scripts/sync-core.mts. Edit the original.
type LineMarker = "//" | "#" | "--";

interface Quote {
  open: string;
  close: string;
  escapes: boolean;
  multiline: boolean;
}

interface Grammar {
  lineMarker: LineMarker;
  hasBlockComments: boolean;
  quotes: readonly Quote[];
  hasCharLiterals: boolean;
  lineMarkerNeedsWordStart: boolean;
  hasHeredocs: boolean;
}

function quote(open: string, close = open, { escapes = true, multiline = false } = {}): Quote {
  return { open, close, escapes, multiline };
}

const DOUBLE = quote('"');
const SINGLE = quote("'");
const TRIPLE_DOUBLE = quote('"""', '"""', { multiline: true });
const TRIPLE_SINGLE = quote("'''", "'''", { multiline: true });

function slashGrammar(quotes: readonly Quote[], hasCharLiterals = false): Grammar {
  return { lineMarker: "//", hasBlockComments: true, quotes, hasCharLiterals, lineMarkerNeedsWordStart: false, hasHeredocs: false };
}

function hashGrammar(quotes: readonly Quote[], isShell = false): Grammar {
  return { lineMarker: "#", hasBlockComments: false, quotes, hasCharLiterals: false, lineMarkerNeedsWordStart: isShell, hasHeredocs: isShell };
}

function dashGrammar(quotes: readonly Quote[]): Grammar {
  return { lineMarker: "--", hasBlockComments: false, quotes, hasCharLiterals: false, lineMarkerNeedsWordStart: false, hasHeredocs: false };
}

const GRAMMARS: ReadonlyArray<readonly [readonly string[], Grammar]> = [
  [["swift"], slashGrammar([quote('#"""', '"""#', { multiline: true }), quote('#"', '"#'), TRIPLE_DOUBLE, DOUBLE])],
  [["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs", "vue", "svelte"], slashGrammar([DOUBLE, SINGLE, quote("`", "`", { multiline: true })])],
  [["css", "scss", "less", "php"], slashGrammar([DOUBLE, SINGLE])],
  [["kt", "kts", "java", "scala", "groovy", "gradle"], slashGrammar([TRIPLE_DOUBLE, DOUBLE], true)],
  [["dart"], slashGrammar([TRIPLE_DOUBLE, TRIPLE_SINGLE, DOUBLE, SINGLE])],
  [["go"], slashGrammar([DOUBLE, quote("`", "`", { escapes: false, multiline: true })], true)],
  [["rs"], slashGrammar([quote('r#"', '"#', { escapes: false, multiline: true }), quote('r"', '"', { escapes: false, multiline: true }), quote('"', '"', { multiline: true })], true)],
  [["c", "h", "cc", "cpp", "hpp", "m", "mm", "cs"], slashGrammar([DOUBLE], true)],
  [["py", "ipynb"], hashGrammar([TRIPLE_DOUBLE, TRIPLE_SINGLE, DOUBLE, SINGLE])],
  [["rb", "rake", "pl", "r"], hashGrammar([DOUBLE, SINGLE])],
  [["sh", "bash", "zsh", "fish"], hashGrammar([quote('"', '"', { multiline: true }), quote("'", "'", { escapes: false, multiline: true })], true)],
  [["sql"], dashGrammar([SINGLE, DOUBLE])],
  [["lua"], dashGrammar([quote("[[", "]]", { escapes: false, multiline: true }), DOUBLE, SINGLE])],
  [["hs"], dashGrammar([DOUBLE])],
];

const GRAMMAR_BY_EXTENSION: ReadonlyMap<string, Grammar> = new Map(
  GRAMMARS.flatMap(([extensions, grammar]) => extensions.map((extension) => [extension, grammar] as const)),
);

const ALLOWED_DIRECTIVES: readonly RegExp[] = [
  /^MARK:/,
  /^(TODO|FIXME)(\([^)]*\))?:\s*\S/,
  /^(swiftlint|swiftformat|sourcery|rubocop|pyright|mypy|pylint|ruff|isort|fmt|pragma|frozen_string_literal|encoding|coding):/,
  /^swift-format-ignore/,
  /^eslint[- ]/,
  /^@ts-/,
  /^(biome-ignore|prettier-ignore|deno-lint-ignore|deno-fmt-ignore)/,
  /^(istanbul|c8|v8) ignore/,
  /^@(jsx|jsxImportSource|jsxRuntime|flow|vitest-environment|jest-environment|license|preserve|generated|vite-ignore)\b/,
  /^[@#]__(PURE|NOINLINE|NO_SIDE_EFFECTS)__$/,
  /^webpack[A-Z]\w*:/,
  /^<reference /,
  /^#?(end)?region\b/,
  /^go:/,
  /^\+build /,
  /^nolint/i,
  /^clang-format /,
  /^language=/,
  /^[#@] ?sourceMappingURL=/,
  /^noqa\b/,
  /^type:\s*ignore/,
  /^shellcheck /,
  /^!\//,
  /^-\*-.*-\*-$/,
  /SPDX-License-Identifier:/,
  /^(\(c\)|©|Copyright\b)/i,
  /\bDO NOT EDIT\b/,
  /^Generated (from|by)\b/,
];

const LINE_MARKER_REPEAT: Readonly<Record<LineMarker, RegExp>> = { "//": /^\/*!?/, "#": /^#*/, "--": /^-*/ };
const CHAR_LITERAL = /^'(\\(u\{[0-9a-fA-F]+\}|.)|[^\\'\n])'/;
const HEREDOC_START = /<<-?\s*["']?([A-Za-z_]\w*)["']?/;

interface Comment {
  bodyLines: readonly string[];
  sourceLine: string;
}

export interface BannedComment {
  line: string;
}

export function findBannedComments(filePath: string, newText: string, previousText = ""): BannedComment[] {
  const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
  const grammar = GRAMMAR_BY_EXTENSION.get(extension);
  if (!grammar) {
    return [];
  }
  const previousCommentCounts = new Map<string, number>();
  for (const comment of extractComments(grammar, previousText)) {
    const key = commentKey(comment);
    previousCommentCounts.set(key, (previousCommentCounts.get(key) ?? 0) + 1);
  }
  const banned: BannedComment[] = [];
  for (const comment of extractComments(grammar, newText)) {
    const key = commentKey(comment);
    const previousCount = previousCommentCounts.get(key) ?? 0;
    if (previousCount > 0) {
      previousCommentCounts.set(key, previousCount - 1);
    } else if (!comment.bodyLines.some(isAllowedDirective)) {
      banned.push({ line: comment.sourceLine });
    }
  }
  return banned;
}

function extractComments(grammar: Grammar, text: string): Comment[] {
  const comments: Comment[] = [];
  let openQuote: Quote | null = null;
  let openBlock: { bodyLines: string[]; sourceLine: string } | null = null;
  let heredocTerminator: string | null = null;

  for (const line of text.split("\n")) {
    if (heredocTerminator !== null) {
      if (line.trim() === heredocTerminator) {
        heredocTerminator = null;
      }
      continue;
    }
    let index = 0;
    while (index < line.length) {
      if (openBlock !== null) {
        const closeIndex = line.indexOf("*/", index);
        openBlock.bodyLines.push(stripBlockDecoration(line.slice(index, closeIndex === -1 ? line.length : closeIndex)));
        if (closeIndex === -1) {
          break;
        }
        comments.push(openBlock);
        openBlock = null;
        index = closeIndex + 2;
      } else if (openQuote !== null) {
        const endIndex = quoteEndIndex(line, index, openQuote);
        if (endIndex === -1) {
          break;
        }
        openQuote = null;
        index = endIndex;
      } else if (grammar.hasBlockComments && line.startsWith("/*", index)) {
        openBlock = { bodyLines: [], sourceLine: line.trim() };
        index += 2;
      } else if (startsLineComment(grammar, line, index)) {
        const body = line.slice(index + grammar.lineMarker.length).replace(LINE_MARKER_REPEAT[grammar.lineMarker], "").trim();
        comments.push({ bodyLines: [body], sourceLine: line.trim() });
        break;
      } else {
        const opening = grammar.quotes.find(({ open }) => line.startsWith(open, index));
        if (opening) {
          openQuote = opening;
          index += opening.open.length;
        } else if (line[index] === "\\") {
          index += 2;
        } else if (grammar.hasCharLiterals && line[index] === "'") {
          index += CHAR_LITERAL.exec(line.slice(index))?.[0].length ?? 1;
        } else {
          index += 1;
        }
      }
    }
    if (openQuote !== null && !openQuote.multiline) {
      openQuote = null;
    }
    if (grammar.hasHeredocs && openQuote === null && openBlock === null) {
      heredocTerminator = HEREDOC_START.exec(line)?.[1] ?? null;
    }
  }
  if (openBlock !== null) {
    comments.push(openBlock);
  }
  return comments;
}

function startsLineComment(grammar: Grammar, line: string, index: number): boolean {
  if (!line.startsWith(grammar.lineMarker, index)) {
    return false;
  }
  const previousCharacter = index > 0 ? line[index - 1] : "";
  if (grammar.lineMarker === "//" && previousCharacter === ":") {
    return false;
  }
  return !grammar.lineMarkerNeedsWordStart || previousCharacter === "" || /\s|;/.test(previousCharacter);
}

function quoteEndIndex(line: string, from: number, { close, escapes }: Quote): number {
  let index = from;
  while (index < line.length) {
    if (escapes && line[index] === "\\") {
      index += 2;
    } else if (line.startsWith(close, index)) {
      return index + close.length;
    } else {
      index += 1;
    }
  }
  return -1;
}

function stripBlockDecoration(segment: string): string {
  return segment
    .trim()
    .replace(/^\*+!?/, "")
    .trim();
}

function commentKey({ bodyLines }: Comment): string {
  return bodyLines.filter((body) => body !== "").join("\n");
}

function isAllowedDirective(body: string): boolean {
  return ALLOWED_DIRECTIVES.some((pattern) => pattern.test(body));
}
