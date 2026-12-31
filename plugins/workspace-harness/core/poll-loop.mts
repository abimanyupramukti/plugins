interface ShellCommand {
  words: string[];
  background: boolean;
}

interface Step {
  name: string;
  args: string[];
  background: boolean;
  isBare: boolean;
  opensLoop: "condition" | "wordList" | null;
  closesLoop: boolean;
}

interface WaitLoop {
  iterations: number;
  endsEarly: boolean;
  pauseSeconds: number;
}

const SHORT_WAIT_SECONDS = 60;
const LONG_SLEEP_SECONDS = 20;
const POLLING_SLEEP_SECONDS = 5;
const SECONDS_PER_UNIT: Readonly<Record<string, number>> = { "": 1, s: 1, m: 60, h: 3600, d: 86400 };
const DURATION = /^(\d+(?:\.\d*)?|\.\d+)([smhd]?)$/;
const ASSIGNMENT = /^\w+(\[[^\]]*\])?\+?=/;
const CONDITION_LOOPS: ReadonlySet<string> = new Set(["while", "until"]);
const WORD_LIST_LOOPS: ReadonlySet<string> = new Set(["for", "select"]);
const PREFIX_KEYWORDS: ReadonlySet<string> = new Set(["do", "then", "else", "elif", "if", "!", "{", "}", "time", "fi", "esac"]);
const LOOP_EXITS: ReadonlySet<string> = new Set(["break", "exit", "return"]);
const BRACE_RANGE = /^\{(\d+)\.\.(\d+)\}$/;
const READ_TIMEOUT = /(?:^| )-[a-zA-Z]*t ?(\d+(?:\.\d+)?)/;
const FOLLOW_FLAG = /^(?:-[a-zA-Z\d]*[fF]|--follow)/;
const PERL_PAUSE = /\b(?:select\s*\(?\s*undef\s*,\s*undef\s*,\s*undef\s*,|sleep\b\s*\(?)\s*(\d*\.?\d+)/;
const PERL_LOOP = /\b(?:while|until|for|foreach)\b/;
const OPERATOR = /(?:&&|\|\||;;|\|&|[;|&\n()])/y;
const HEREDOC_OPERATOR = /<<(?!<)-?/y;
const REDIRECT_OPERATOR = /(?:<<<|&>>?|[<>][<>&|]?)/y;
const SUBSTITUTION = "$()";

export function hasForegroundPolling(script: string): boolean {
  let loopDepth = 0;
  return parseSteps(script).some((step, stepIndex) => {
    loopDepth += step.opensLoop ? 1 : 0;
    loopDepth -= step.closesLoop ? 1 : 0;
    if (step.background) {
      return false;
    }
    const isLeading = stepIndex === 0 && step.isBare;
    const seconds = pauseSeconds(step);
    return loopDepth > 0 ? seconds >= POLLING_SLEEP_SECONDS : !isLeading && seconds >= LONG_SLEEP_SECONDS;
  });
}

export function canWaitOverAMinute(script: string): boolean {
  const openLoops: WaitLoop[] = [];
  const steps = parseSteps(script);
  return steps.some((step, stepIndex) => {
    if (step.closesLoop) {
      const seconds = longestWait(openLoops.pop());
      const parent = openLoops.at(-1);
      if (parent) {
        parent.pauseSeconds += seconds;
      }
      return !step.background && seconds > SHORT_WAIT_SECONDS;
    }
    if (step.opensLoop) {
      openLoops.push({ iterations: countIterations(step, steps[stepIndex + 1]), endsEarly: step.opensLoop === "condition", pauseSeconds: 0 });
    }
    if (step.background) {
      return false;
    }
    const loop = openLoops.at(-1);
    if (loop) {
      loop.pauseSeconds += pauseSeconds(step);
      loop.endsEarly ||= LOOP_EXITS.has(step.name);
    }
    return followsFile(step) || loopsInsidePerl(step);
  });
}

function parseSteps(script: string): Step[] {
  const commands: ShellCommand[] = [];
  scanCommands(script.replaceAll("\\\n", ""), 0, commands);
  return commands.map(toStep);
}

function toStep({ words, background }: ShellCommand): Step {
  const nameIndex = words.findIndex((word) => !isPrefix(word));
  const prefixes = nameIndex === -1 ? words : words.slice(0, nameIndex);
  const name = nameIndex === -1 ? "" : (words[nameIndex].split("/").at(-1) ?? "");
  const opensWordList = WORD_LIST_LOOPS.has(name);
  const opensCondition = prefixes.some((word) => CONDITION_LOOPS.has(word));
  return {
    name,
    args: nameIndex === -1 ? [] : words.slice(nameIndex + 1),
    background,
    isBare: prefixes.length === 0,
    opensLoop: opensWordList ? "wordList" : opensCondition ? "condition" : null,
    closesLoop: prefixes.includes("done"),
  };
}

function isPrefix(word: string): boolean {
  return CONDITION_LOOPS.has(word) || word === "done" || PREFIX_KEYWORDS.has(word) || ASSIGNMENT.test(word);
}

function longestWait(loop: WaitLoop | undefined): number {
  if (!loop?.endsEarly || loop.pauseSeconds === 0) {
    return 0;
  }
  const seconds = loop.iterations * loop.pauseSeconds;
  return Number.isNaN(seconds) ? 0 : seconds;
}

function countIterations({ opensLoop, name, args }: Step, next: Step | undefined): number {
  if (opensLoop === "condition") {
    return name === "read" && readTimeout(args) === 0 ? NaN : Infinity;
  }
  const list = args.slice(args.indexOf("in") + 1);
  if (list.length === 1 && list[0] === SUBSTITUTION) {
    return next?.name === "seq" ? seqLength(next.args.map(Number)) : NaN;
  }
  const [, first, last] = BRACE_RANGE.exec(list[0] ?? "") ?? [];
  return last === undefined ? list.length : Math.abs(Number(last) - Number(first)) + 1;
}

function seqLength(bounds: readonly number[]): number {
  const last = bounds.at(-1) ?? NaN;
  const first = bounds.length > 1 ? bounds[0] : 1;
  const step = bounds.length > 2 ? bounds[1] : 1;
  return Math.max(0, Math.floor((last - first) / step) + 1);
}

function pauseSeconds({ name, args }: Step): number {
  switch (name) {
    case "sleep":
      return sleepSeconds(args);
    case "read":
      return readTimeout(args);
    case "perl":
      return Number(PERL_PAUSE.exec(args.join(" "))?.[1] ?? 0);
    default:
      return 0;
  }
}

function readTimeout(args: readonly string[]): number {
  const [, joined] = READ_TIMEOUT.exec(args.join(" ")) ?? [];
  return Number(joined ?? 0);
}

function followsFile({ name, args }: Step): boolean {
  return name === "tail" && args.some((argument) => FOLLOW_FLAG.test(argument));
}

function loopsInsidePerl({ name, args }: Step): boolean {
  const program = args.join(" ");
  return name === "perl" && PERL_PAUSE.test(program) && PERL_LOOP.test(program);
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
