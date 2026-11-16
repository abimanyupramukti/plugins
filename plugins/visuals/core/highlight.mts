export const TOKEN_CLASSES = ["kw", "str", "ty", "num", "com", "fn", "attr", "var", "key"] as const;

type TokenClass = (typeof TOKEN_CLASSES)[number];

interface Grammar {
  pattern: RegExp;
  keywords: ReadonlySet<string>;
  capitalizedWordsAreTypes: boolean;
  stringsBeforeColonAreKeys: boolean;
}

const C_COMMENTS = String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/`;
const NUMBER = String.raw`\b\d[\d_]*(?:\.\d+)?\b`;
const HEX_NUMBER = String.raw`\b0[xX][\da-fA-F]+\b`;
const PREPROCESSOR_LINE = String.raw`(?<=^[ \t]*)#(?:include|import|define|undef|ifdef|ifndef|if|elif|else|endif|pragma|error|warning|line)\b`;
const WORD = String.raw`[A-Za-z_$][\w$]*`;

const SWIFT_KEYWORDS = words(`actor any as associatedtype async await break case catch class continue default defer deinit do else enum
  extension fallthrough false fileprivate final for func guard if import in indirect init inout internal is let mutating nil nonisolated
  open operator override private protocol public repeat rethrows return self Self some static struct subscript super switch throw throws
  true try typealias var where while`);
const SHELL_KEYWORDS = words(`if then else elif fi for while until do done case esac in function select return exit local export set
  unset trap shift readonly`);
const SCRIPT_KEYWORDS = words(`as async await break case catch class const continue debugger default delete do else enum export extends
  false finally for from function if implements import in instanceof interface let new null of private protected public readonly
  return static super switch this throw true try type typeof undefined var void while yield`);
const JSON_KEYWORDS = words("true false null");
const OBJC_KEYWORDS = words(`auto break case char const continue default do double else enum extern float for goto if inline int long
  register return short signed sizeof static struct switch typedef union unsigned void volatile while self super nil Nil YES NO NULL id
  instancetype BOOL SEL IMP Class nonatomic atomic strong weak copy assign readonly readwrite nullable nonnull __block __weak __strong
  typeof true false`);
const GENERIC_KEYWORDS = words(`if else elif for foreach while do loop break continue return yield func fn function def lambda class
  struct enum interface trait impl module package import from export use using namespace let var val const mut static public private
  protected internal final abstract override new delete this self super true false null nil none None True False and or not in is as
  async await try catch except finally throw throws raise with match case switch default when where type typedef extends implements
  begin end then unless until`);

const GRAMMARS: Record<string, Grammar> = {
  swift: {
    pattern: new RegExp(
      `(?<com>${C_COMMENTS})|(?<str>"""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\\\n])*")|(?<attr>[@#][A-Za-z_]\\w*)|(?<num>${NUMBER})|(?<word>${WORD})`,
      "g",
    ),
    keywords: SWIFT_KEYWORDS,
    capitalizedWordsAreTypes: true,
    stringsBeforeColonAreKeys: false,
  },
  shell: {
    pattern: new RegExp(
      `(?<com>(?<![^\\s])#[^\\n]*)|(?<str>"(?:\\\\.|[^"\\\\])*"|'[^']*')|(?<variable>\\$(?:\\{[^}]*\\}|[A-Za-z_]\\w*|[0-9@#?$!*-]))|(?<num>(?<![\\w.-])\\d+(?:\\.\\d+)?(?![\\w.-]))|(?<word>[A-Za-z_][\\w-]*)`,
      "g",
    ),
    keywords: SHELL_KEYWORDS,
    capitalizedWordsAreTypes: false,
    stringsBeforeColonAreKeys: false,
  },
  json: {
    pattern: new RegExp(`(?<str>"(?:\\\\.|[^"\\\\\\n])*")|(?<num>-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)|(?<word>[A-Za-z_]\\w*)`, "g"),
    keywords: JSON_KEYWORDS,
    capitalizedWordsAreTypes: false,
    stringsBeforeColonAreKeys: true,
  },
  objc: {
    pattern: new RegExp(
      `(?<com>${C_COMMENTS})|(?<attr>(?<=^[ \\t]*)#[ \\t]*[A-Za-z_]\\w*|@[A-Za-z_]\\w*)|(?<str>@?"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])+')|(?<num>${HEX_NUMBER}|${NUMBER})|(?<word>${WORD})`,
      "gm",
    ),
    keywords: OBJC_KEYWORDS,
    capitalizedWordsAreTypes: true,
    stringsBeforeColonAreKeys: false,
  },
  generic: {
    pattern: new RegExp(
      `(?<attr>${PREPROCESSOR_LINE})|(?<com>${C_COMMENTS}|<!--[\\s\\S]*?-->|(?<![^\\s])#[^\\n]*)|(?<str>"(?:\\\\.|[^"\\\\\\n])*"|(?<!\\w)'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(?<num>${HEX_NUMBER}|${NUMBER})|(?<word>${WORD})`,
      "gm",
    ),
    keywords: GENERIC_KEYWORDS,
    capitalizedWordsAreTypes: false,
    stringsBeforeColonAreKeys: false,
  },
  script: {
    pattern: new RegExp(
      `(?<com>${C_COMMENTS})|(?<str>\`(?:\\\\.|[^\`\\\\])*\`|"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*')|(?<num>${NUMBER})|(?<word>${WORD})`,
      "g",
    ),
    keywords: SCRIPT_KEYWORDS,
    capitalizedWordsAreTypes: true,
    stringsBeforeColonAreKeys: false,
  },
};

const LANGUAGE_GRAMMAR: Record<string, string> = {
  swift: "swift",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  shell: "shell",
  json: "json",
  ts: "script",
  typescript: "script",
  js: "script",
  javascript: "script",
  objc: "objc",
  "objective-c": "objc",
  objectivec: "objc",
  "obj-c": "objc",
  m: "objc",
  mm: "objc",
};

const PLAIN_LANGUAGES: readonly string[] = ["", "text", "txt", "plain", "plaintext", "output", "console", "log"];

export const SHELL_LANGUAGES: readonly string[] = ["sh", "bash", "zsh", "shell"];

export function highlightCode(source: string, language: string, markedLines: ReadonlySet<number> = new Set()): string {
  const lines = language === "diff" ? highlightDiff(source) : highlightTokens(source, grammarFor(language));
  return lines
    .map(({ html, className }, index) => `<span class="${["ln", className, markedLines.has(index + 1) ? "marked" : ""].filter(Boolean).join(" ")}">${html}</span>`)
    .join("");
}

export function parseLineRanges(spec: string): Set<number> {
  const lines = new Set<number>();
  for (const part of spec.split(",")) {
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part);
    if (!match?.[1]) {
      throw new Error(`"${part.trim()}" is not a line or a range like 3-5`);
    }
    const from = Number(match[1]);
    const to = Number(match[2] ?? match[1]);
    if (to < from) {
      throw new Error(`"${part.trim()}" ends before it starts`);
    }
    for (let line = from; line <= to; line += 1) {
      lines.add(line);
    }
  }
  return lines;
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

interface HighlightedLine {
  html: string;
  className: string;
}

function grammarFor(language: string): Grammar | null {
  const normalized = language.toLowerCase();
  if (PLAIN_LANGUAGES.includes(normalized)) {
    return null;
  }
  return GRAMMARS[LANGUAGE_GRAMMAR[normalized] ?? "generic"] ?? null;
}

function highlightTokens(source: string, grammar: Grammar | null): HighlightedLine[] {
  const lines: string[][] = [[]];
  const push = (text: string, tokenClass: TokenClass | null) => {
    text.split("\n").forEach((part, index) => {
      if (index > 0) {
        lines.push([]);
      }
      if (part !== "") {
        lines[lines.length - 1]?.push(tokenClass ? `<span class="tk-${tokenClass}">${escapeHtml(part)}</span>` : escapeHtml(part));
      }
    });
  };
  let cursor = 0;
  for (const match of grammar ? source.matchAll(grammar.pattern) : []) {
    push(source.slice(cursor, match.index), null);
    push(match[0], grammar ? classify(match, grammar, source) : null);
    cursor = match.index + match[0].length;
  }
  push(source.slice(cursor), null);
  return lines.map((parts) => ({ html: parts.join(""), className: "" }));
}

function classify(match: RegExpMatchArray, grammar: Grammar, source: string): TokenClass | null {
  const { com, str, attr, num, variable, word } = match.groups ?? {};
  if (com !== undefined) {
    return "com";
  }
  if (str !== undefined) {
    const followedByColon = /^\s*:/.test(source.slice((match.index ?? 0) + str.length));
    return grammar.stringsBeforeColonAreKeys && followedByColon ? "key" : "str";
  }
  if (attr !== undefined) {
    return "attr";
  }
  if (num !== undefined) {
    return "num";
  }
  if (variable !== undefined) {
    return "var";
  }
  if (word === undefined) {
    return null;
  }
  if (grammar.keywords.has(word)) {
    return "kw";
  }
  if (grammar.capitalizedWordsAreTypes && /^[A-Z]/.test(word)) {
    return "ty";
  }
  return source[(match.index ?? 0) + word.length] === "(" ? "fn" : null;
}

function highlightDiff(source: string): HighlightedLine[] {
  return source.split("\n").map((line) => ({ html: escapeHtml(line), className: diffLineClass(line) }));
}

function diffLineClass(line: string): string {
  if (/^(\+\+\+|---|diff |index )/.test(line)) {
    return "meta";
  }
  if (line.startsWith("@@")) {
    return "hunk";
  }
  if (line.startsWith("+")) {
    return "add";
  }
  return line.startsWith("-") ? "del" : "";
}

function words(list: string): Set<string> {
  return new Set(list.split(/\s+/).filter(Boolean));
}
