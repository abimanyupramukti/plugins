// Generated from plugins/workspace-harness/core by scripts/sync-core.mts. Edit the original.
type CommentSyntax = "slash" | "hash" | "dash";

const SYNTAX_BY_EXTENSION: ReadonlyMap<string, CommentSyntax> = new Map([
  ...["swift", "ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs", "kt", "kts", "java", "go", "rs", "c", "h", "cc", "cpp", "hpp", "m", "mm", "cs", "dart", "scala", "php", "groovy", "gradle", "vue", "svelte", "css", "scss", "less"].map(
    (extension) => [extension, "slash"] as const,
  ),
  ...["py", "ipynb", "rb", "rake", "sh", "bash", "zsh", "fish", "pl", "r"].map((extension) => [extension, "hash"] as const),
  ...["sql", "lua", "hs"].map((extension) => [extension, "dash"] as const),
]);

const ALLOWED_DIRECTIVES: readonly RegExp[] = [
  /^MARK:/,
  /^(TODO|FIXME)(\([^)]*\))?:\s*\S/,
  /^(swiftlint|swiftformat|sourcery|rubocop|pyright|mypy|pylint|ruff|isort|fmt|pragma|frozen_string_literal|encoding|coding):/,
  /^swift-format-ignore/,
  /^eslint[- ]/,
  /^@ts-/,
  /^(biome-ignore|prettier-ignore|deno-lint-ignore|deno-fmt-ignore)/,
  /^(istanbul|c8|v8) ignore/,
  /^@(jsx|jsxImportSource|jsxRuntime|flow|vitest-environment|jest-environment|license|preserve|generated)\b/,
  /^<reference /,
  /^#?(end)?region\b/,
  /^go:/,
  /^\+build /,
  /^nolint/i,
  /^clang-format /,
  /^[#@] ?sourceMappingURL=/,
  /^noqa\b/,
  /^type:\s*ignore/,
  /^shellcheck /,
  /^-\*-.*-\*-$/,
  /SPDX-License-Identifier:/,
  /^(\(c\)|©|Copyright\b)/i,
  /\bDO NOT EDIT\b/,
  /^Generated (from|by)\b/,
];

export interface BannedComment {
  line: string;
}

export function commentSyntaxFor(filePath: string): CommentSyntax | null {
  const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
  return SYNTAX_BY_EXTENSION.get(extension) ?? null;
}

export function findBannedComments(filePath: string, newText: string, previousText = ""): BannedComment[] {
  const syntax = commentSyntaxFor(filePath);
  if (!syntax) {
    return [];
  }
  const remainingPreviousLines = countLines(previousText);
  const banned: BannedComment[] = [];
  let openBlock: AddedLine[] | null = null;

  for (const rawLine of newText.split("\n")) {
    const line = rawLine.trim();
    const current = { line, isAdded: consumePreviousLine(remainingPreviousLines, line) };

    if (openBlock === null && syntax === "slash" && line.startsWith("/*")) {
      openBlock = [];
    }
    if (openBlock !== null) {
      openBlock.push(current);
      if (line.includes("*/")) {
        banned.push(...bannedInBlock(openBlock));
        openBlock = null;
      }
    } else if (startsLineComment(syntax, line) && current.isAdded && !isAllowedDirective(lineCommentBody(syntax, line))) {
      banned.push({ line });
    }
  }
  if (openBlock !== null) {
    banned.push(...bannedInBlock(openBlock));
  }
  return banned;
}

interface AddedLine {
  line: string;
  isAdded: boolean;
}

function bannedInBlock(block: readonly AddedLine[]): BannedComment[] {
  const bodies = block.map(({ line }) => stripBlockDecoration(line));
  if (bodies.some(isAllowedDirective) || !block.some(({ isAdded }) => isAdded)) {
    return [];
  }
  const firstWordedLine = block.find(({ line }) => stripBlockDecoration(line) !== "") ?? block[0];
  return [{ line: firstWordedLine.line }];
}

function startsLineComment(syntax: CommentSyntax, line: string): boolean {
  switch (syntax) {
    case "slash":
      return line.startsWith("//");
    case "hash":
      return line.startsWith("#");
    case "dash":
      return line.startsWith("--");
  }
}

function lineCommentBody(syntax: CommentSyntax, line: string): string {
  if (syntax === "hash" && line.startsWith("#!")) {
    return "DO NOT EDIT";
  }
  const markerPattern = { slash: /^\/{2,}!?/, hash: /^#+/, dash: /^-{2,}/ }[syntax];
  return line.replace(markerPattern, "").trim();
}

function stripBlockDecoration(line: string): string {
  return line
    .replace(/^\/\*+!?/, "")
    .replace(/\*+\/$/, "")
    .replace(/^\*+/, "")
    .trim();
}

function isAllowedDirective(body: string): boolean {
  return ALLOWED_DIRECTIVES.some((pattern) => pattern.test(body));
}

function countLines(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of text.split("\n")) {
    const key = line.trim();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function consumePreviousLine(remaining: Map<string, number>, line: string): boolean {
  const count = remaining.get(line) ?? 0;
  if (count === 0) {
    return true;
  }
  remaining.set(line, count - 1);
  return false;
}
