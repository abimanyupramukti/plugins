export interface PrCreateArgs {
  title: string | null;
  body: string | null;
  bodyFile: string | null;
  head: string | null;
  fill: boolean;
}

export interface PlanLintRules {
  prefixes: string[];
  deny: string[];
}

export interface T3PrWrite {
  isUpdate: boolean;
  number: number | null;
  args: PrCreateArgs;
}

const T3_PR_WRITE = /^mcp__t3-code__pull_request_(create|update)$/;
const PLAN_TITLE = /^#\s+Migration plan:/;
const DENY_LINE = /^\s*(?:[-*]\s+)?(?:PR deny patterns|Private-ref patterns)\b[^:\n]*:(.*)$/i;
const PREFIX_LINE = /^\s*(?:[-*]\s+)?Branch prefix\s*:(.*)$/i;
const BACKTICKED = /`([^`]+)`/g;
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const OPERATORS = ["&&", "||", ";", "|", "&", "\n"];
const FILL_FLAGS = new Set(["--fill", "--fill-first", "--fill-verbose", "-f"]);

export function bashCommand(input: Record<string, unknown>): string | null {
  const toolInput = input.tool_input;
  if (input.tool_name !== "Bash" || typeof toolInput !== "object" || toolInput === null) {
    return null;
  }
  const command = (toolInput as Record<string, unknown>).command;
  return typeof command === "string" ? command : null;
}

export function t3PrWrite(input: Record<string, unknown>): T3PrWrite | null {
  const kind = typeof input.tool_name === "string" ? T3_PR_WRITE.exec(input.tool_name)?.[1] : undefined;
  const toolInput = input.tool_input;
  if (!kind || typeof toolInput !== "object" || toolInput === null) {
    return null;
  }
  const fields = toolInput as Record<string, unknown>;
  if (typeof fields.repository === "string" || typeof fields.environmentId === "string") {
    return null;
  }
  const text = (key: string) => (typeof fields[key] === "string" ? (fields[key] as string) : null);
  return {
    isUpdate: kind === "update",
    number: typeof fields.number === "number" ? fields.number : null,
    args: { title: text("title"), body: text("body"), bodyFile: null, head: text("head"), fill: false },
  };
}

export function changesPrText({ title, body }: PrCreateArgs): boolean {
  return title !== null || body !== null;
}

export function fillFromPr(args: PrCreateArgs, prJson: string): PrCreateArgs {
  const pr = JSON.parse(prJson) as { title: string; body: string; headRefName: string };
  return { ...args, title: args.title ?? pr.title, body: args.body ?? pr.body, head: pr.headRefName };
}

export function splitShellCommands(command: string): string[][] | null {
  const commands: string[][] = [];
  let words: string[] = [];
  let word = "";
  let inWord = false;
  let index = 0;
  const endWord = () => {
    if (inWord) {
      words.push(word);
    }
    word = "";
    inWord = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length > 0) {
      commands.push(words);
    }
    words = [];
  };
  while (index < command.length) {
    const char = command[index];
    const operator = OPERATORS.find((candidate) => command.startsWith(candidate, index));
    if (operator) {
      endCommand();
      index += operator.length;
    } else if (char === " " || char === "\t") {
      endWord();
      index += 1;
    } else if (char === "'") {
      const close = command.indexOf("'", index + 1);
      if (close === -1) {
        return null;
      }
      word += command.slice(index + 1, close);
      inWord = true;
      index = close + 1;
    } else if (char === '"') {
      const quoted = readDoubleQuoted(command, index + 1);
      if (!quoted) {
        return null;
      }
      word += quoted.text;
      inWord = true;
      index = quoted.end;
    } else if (char === "\\") {
      if (command[index + 1] === "\n") {
        index += 2;
        continue;
      }
      word += command[index + 1] ?? "";
      inWord = true;
      index += 2;
    } else if (char === "$" || char === "`" || char === "<" || char === ">" || char === "(" || char === ")") {
      return null;
    } else {
      word += char;
      inWord = true;
      index += 1;
    }
  }
  endCommand();
  return commands;
}

function readDoubleQuoted(command: string, start: number): { text: string; end: number } | null {
  let text = "";
  let index = start;
  while (index < command.length) {
    const char = command[index];
    if (char === '"') {
      return { text, end: index + 1 };
    }
    if (char === "$" || char === "`") {
      return null;
    }
    if (char === "\\" && ['"', "\\", "$", "`", "\n"].includes(command[index + 1] ?? "")) {
      text += command[index + 1] === "\n" ? "" : command[index + 1];
      index += 2;
      continue;
    }
    text += char;
    index += 1;
  }
  return null;
}

export function findPrCreate(commands: readonly string[][]): string[] | null {
  for (const words of commands) {
    let start = 0;
    while (start < words.length && ENV_ASSIGNMENT.test(words[start])) {
      start += 1;
    }
    if (words[start] === "gh" && words[start + 1] === "pr" && words[start + 2] === "create") {
      return words.slice(start + 3);
    }
  }
  return null;
}

export function parsePrCreateArgs(args: readonly string[]): PrCreateArgs {
  const parsed: PrCreateArgs = { title: null, body: null, bodyFile: null, head: null, fill: false };
  const valued: Record<string, keyof Omit<PrCreateArgs, "fill">> = {
    "--title": "title",
    "-t": "title",
    "--body": "body",
    "-b": "body",
    "--body-file": "bodyFile",
    "-F": "bodyFile",
    "--head": "head",
    "-H": "head",
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (FILL_FLAGS.has(arg)) {
      parsed.fill = true;
      continue;
    }
    const equals = arg.indexOf("=");
    if (arg.startsWith("--") && equals > 0 && valued[arg.slice(0, equals)]) {
      parsed[valued[arg.slice(0, equals)]] = arg.slice(equals + 1);
      continue;
    }
    const key = valued[arg];
    if (key && index + 1 < args.length) {
      parsed[key] = args[index + 1];
      index += 1;
    }
  }
  return parsed;
}

export function isPlanFileText(text: string): boolean {
  const firstLine = text.split("\n").find((line) => line.trim() !== "");
  return firstLine !== undefined && PLAN_TITLE.test(firstLine.trim());
}

export function planLintRules(texts: readonly string[]): PlanLintRules {
  const prefixes = new Set<string>();
  const deny = new Set<string>();
  for (const text of texts) {
    for (const line of text.split("\n")) {
      const denyMatch = DENY_LINE.exec(line);
      if (denyMatch) {
        for (const pattern of denyMatch[1].matchAll(BACKTICKED)) {
          if (isValidPattern(pattern[1])) {
            deny.add(pattern[1]);
          }
        }
      }
      const prefixMatch = PREFIX_LINE.exec(line);
      if (prefixMatch) {
        const prefix = branchPrefix(prefixMatch[1]);
        if (prefix) {
          prefixes.add(prefix);
        }
      }
    }
  }
  return { prefixes: [...prefixes], deny: [...deny] };
}

function branchPrefix(value: string): string | null {
  const prefix = value.replace(/`/g, "").trim().split(/[<\s]/)[0];
  return prefix && !prefix.startsWith("<") ? prefix : null;
}

function isValidPattern(pattern: string): boolean {
  if (pattern.startsWith("<")) {
    return false;
  }
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

export function isMigrationBranch(branch: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => branch.startsWith(prefix));
}

export function prLintArgs(title: string, deny: readonly string[]): string[] {
  return ["--title", title, "--body-file", "-", ...deny.flatMap((pattern) => ["--deny", pattern])];
}

export function denyOutput(lintOutput: string): string {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: `pr-lint (migration-workflow) blocked this PR: fix the title or body and try again.\n${lintOutput.trim()}`,
    },
  });
}
