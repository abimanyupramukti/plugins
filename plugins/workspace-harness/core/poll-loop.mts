interface ShellCommand {
  words: string[];
  background: boolean;
}

const LONG_SLEEP_SECONDS = 20;
const POLLING_SLEEP_SECONDS = 5;
const SECONDS_PER_UNIT: Readonly<Record<string, number>> = { "": 1, s: 1, m: 60, h: 3600, d: 86400 };
const DURATION = /^(\d+(?:\.\d*)?|\.\d+)([smhd]?)$/;
const ASSIGNMENT = /^\w+(\[[^\]]*\])?\+?=/;
const CONDITION_LOOPS: ReadonlySet<string> = new Set(["while", "until"]);
const WORD_LIST_LOOPS: ReadonlySet<string> = new Set(["for", "select"]);
const PREFIX_KEYWORDS: ReadonlySet<string> = new Set(["do", "then", "else", "elif", "if", "!", "{", "}", "time", "fi", "esac"]);
const OPERATOR = /(?:&&|\|\||;;|\|&|[;|&\n()])/y;
const HEREDOC_OPERATOR = /<<(?!<)-?/y;
const REDIRECT_OPERATOR = /(?:<<<|&>>?|[<>][<>&|]?)/y;
const SUBSTITUTION = "$()";

export function hasForegroundPolling(script: string): boolean {
  const commands: ShellCommand[] = [];
  scanCommands(script.replaceAll("\\\n", ""), 0, commands);
  let loopDepth = 0;
  return commands.some(({ words, background }, commandIndex) => {
    let index = 0;
    for (; index < words.length; index += 1) {
      const word = words[index];
      if (CONDITION_LOOPS.has(word)) {
        loopDepth += 1;
      } else if (word === "done") {
        loopDepth -= 1;
      } else if (!PREFIX_KEYWORDS.has(word) && !ASSIGNMENT.test(word)) {
        break;
      }
    }
    const name = words[index] ?? "";
    if (WORD_LIST_LOOPS.has(name)) {
      loopDepth += 1;
    }
    if (background || name.split("/").at(-1) !== "sleep") {
      return false;
    }
    const isLeading = commandIndex === 0 && index === 0;
    const seconds = sleepSeconds(words.slice(index + 1));
    return loopDepth > 0 ? seconds >= POLLING_SLEEP_SECONDS : !isLeading && seconds >= LONG_SLEEP_SECONDS;
  });
}

function sleepSeconds(durations: readonly string[]): number {
  return durations.reduce((total, duration) => {
    const [, amount, unit] = DURATION.exec(duration) ?? [];
    return total + Number(amount) * SECONDS_PER_UNIT[unit ?? ""];
  }, 0);
}

function scanCommands(source: string, from: number, commands: ShellCommand[]): number {
  let index = from;
  let command: ShellCommand | null = null;
  let word: string | null = null;
  let nextWordRole: "argument" | "redirectTarget" | "heredocDelimiter" = "argument";
  const heredocDelimiters: string[] = [];
  const openGroups: number[] = [];
  let closedGroupStart: number | null = null;

  const endWord = () => {
    if (word === null) {
      return;
    }
    if (nextWordRole === "heredocDelimiter") {
      heredocDelimiters.push(word);
    } else if (nextWordRole === "argument") {
      command?.words.push(word);
    }
    nextWordRole = "argument";
    word = null;
  };
  const extendWord = (text: string) => {
    if (command === null) {
      command = { words: [], background: false };
      commands.push(command);
    }
    word = (word ?? "") + text;
  };
  const endCommand = () => {
    endWord();
    command = null;
    nextWordRole = "argument";
  };
  const match = (pattern: RegExp): string | null => {
    pattern.lastIndex = index;
    return pattern.exec(source)?.[0] ?? null;
  };

  while (index < source.length) {
    const character = source[index];
    let matched: string | null;
    if (character === " " || character === "\t") {
      endWord();
      index += 1;
    } else if (character === "#" && word === null) {
      const newline = source.indexOf("\n", index);
      index = newline === -1 ? source.length : newline;
    } else if (character === "\\") {
      extendWord(source[index + 1] ?? "");
      index += 2;
    } else if (character === "'") {
      const close = source.indexOf("'", index + 1);
      const end = close === -1 ? source.length : close;
      extendWord(source.slice(index + 1, end));
      index = end + 1;
    } else if (character === '"') {
      extendWord("");
      index = scanDoubleQuoted(source, index + 1, commands, extendWord);
    } else if (source.startsWith("$((", index) || source.startsWith("((", index)) {
      if (character === "$") {
        extendWord(SUBSTITUTION);
      }
      index = afterBalancedParentheses(source, source.indexOf("(", index));
    } else if (source.startsWith("$(", index)) {
      extendWord(SUBSTITUTION);
      index = scanCommands(source, index + 2, commands) + 1;
    } else if ((matched = match(HEREDOC_OPERATOR))) {
      endWord();
      nextWordRole = "heredocDelimiter";
      index += matched.length;
    } else if ((matched = match(REDIRECT_OPERATOR))) {
      if (/^\d+$/.test(word ?? "")) {
        word = null;
      }
      endWord();
      nextWordRole = "redirectTarget";
      index += matched.length;
    } else if ((matched = match(OPERATOR))) {
      if (matched === "&") {
        endWord();
        const backgrounded = closedGroupStart === null ? (command ? [command] : []) : commands.slice(closedGroupStart);
        backgrounded.forEach((each) => (each.background = true));
      }
      endCommand();
      closedGroupStart = null;
      index += matched.length;
      if (matched === "(") {
        openGroups.push(commands.length);
      } else if (matched === ")") {
        const groupStart = openGroups.pop();
        if (groupStart === undefined && from > 0) {
          return index - 1;
        }
        closedGroupStart = groupStart ?? null;
      } else if (matched === "\n") {
        index = afterHeredocBodies(source, index, heredocDelimiters);
      }
    } else {
      extendWord(character);
      index += 1;
    }
  }
  endWord();
  return source.length;
}

function scanDoubleQuoted(source: string, from: number, commands: ShellCommand[], extendWord: (text: string) => void): number {
  let index = from;
  while (index < source.length && source[index] !== '"') {
    if (source[index] === "\\") {
      extendWord(source[index + 1] ?? "");
      index += 2;
    } else if (source.startsWith("$(", index) && !source.startsWith("$((", index)) {
      extendWord(SUBSTITUTION);
      index = scanCommands(source, index + 2, commands) + 1;
    } else {
      extendWord(source[index]);
      index += 1;
    }
  }
  return index + 1;
}

function afterBalancedParentheses(source: string, openIndex: number): number {
  let depth = 0;
  for (let index = openIndex; index < source.length; index += 1) {
    depth += source[index] === "(" ? 1 : source[index] === ")" ? -1 : 0;
    if (depth === 0) {
      return index + 1;
    }
  }
  return source.length;
}

function afterHeredocBodies(source: string, from: number, delimiters: string[]): number {
  let index = from;
  while (delimiters.length > 0 && index < source.length) {
    const newline = source.indexOf("\n", index);
    const end = newline === -1 ? source.length : newline;
    if (source.slice(index, end).trim() === delimiters[0]) {
      delimiters.shift();
    }
    index = end + 1;
  }
  return index;
}
