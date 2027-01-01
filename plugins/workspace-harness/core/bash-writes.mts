export interface InlineFileWrite {
  path: string;
  text: string;
  appends: boolean;
}

interface WriteTarget {
  path: string;
  appends: boolean;
}

interface Segment {
  words: string[];
  redirects: WriteTarget[];
  readsPipe: boolean;
}

interface Heredoc {
  delimiter: string;
  stripsTabs: boolean;
  segmentIndex: number;
}

const SHELL_TOKEN = /<<<|<<-?|&>>?|\d*>>?[|&]?|\d*<[&>]?|&&|\|\||\|&?|[;&()]|(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s"'\\<>|&;()])+/g;
const STDOUT_REDIRECT = /^1?(>>?)\|?$/;
const ANY_REDIRECT = /^(?:\d*[<>]|&>)/;
const SEGMENT_SEPARATOR = /^(?:&&|\|\||\|&?|[;&()])$/;
const COMMAND_PREFIX = /^(?:then|do|else|sudo|[{!]|\w+=.*)$/;
const TEE_APPEND = /^(?:-[a-z]*a[a-z]*|--append)$/;

export function inlineFileWrites(script: string): InlineFileWrite[] {
  const lines = script.split("\n");
  const writes: InlineFileWrite[] = [];
  let directory = "";
  let index = 0;
  while (index < lines.length) {
    let commandLine = lines[index++];
    while (commandLine.endsWith("\\") && index < lines.length) {
      commandLine = commandLine.slice(0, -1) + lines[index++];
    }
    const { segments, heredocs } = parseCommandLine(commandLine);
    const directories = segments.map((segment) => (directory = directoryAfter(segment, directory)));
    for (const { delimiter, stripsTabs, segmentIndex } of heredocs) {
      const body: string[] = [];
      while (index < lines.length && !closesHeredoc(lines[index], delimiter, stripsTabs)) {
        body.push(lines[index++]);
      }
      index += 1;
      for (const { path, appends } of targetsOfInput(segments, segmentIndex)) {
        writes.push({ path: resolveFrom(directories[segmentIndex], path), text: body.join("\n"), appends });
      }
    }
  }
  return writes;
}

function parseCommandLine(line: string): { segments: Segment[]; heredocs: Heredoc[] } {
  const tokens = line.match(SHELL_TOKEN) ?? [];
  const segments: Segment[] = [{ words: [], redirects: [], readsPipe: false }];
  const heredocs: Heredoc[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const segment = segments[segments.length - 1];
    if (token.startsWith("#")) {
      break;
    }
    if (SEGMENT_SEPARATOR.test(token)) {
      segments.push({ words: [], redirects: [], readsPipe: token.startsWith("|") && token !== "||" });
    } else if (token === "<<" || token === "<<-") {
      heredocs.push({ delimiter: unquote(tokens[++index] ?? ""), stripsTabs: token === "<<-", segmentIndex: segments.length - 1 });
    } else if (ANY_REDIRECT.test(token)) {
      const path = unquote(tokens[++index] ?? "");
      const operator = STDOUT_REDIRECT.exec(token)?.[1];
      if (operator) {
        segment.redirects.push({ path, appends: operator === ">>" });
      }
    } else {
      segment.words.push(unquote(token));
    }
  }
  return { segments, heredocs };
}

function targetsOfInput(segments: readonly Segment[], segmentIndex: number): WriteTarget[] {
  const segment = segments[segmentIndex];
  const [name, ...args] = commandWords(segment);
  if (name !== "cat" && name !== "tee") {
    return [];
  }
  const appends = args.some((argument) => TEE_APPEND.test(argument));
  const teeTargets = name === "tee" ? args.filter((argument) => !argument.startsWith("-")).map((path) => ({ path, appends })) : [];
  const pipedTargets = segment.redirects.length === 0 && segments[segmentIndex + 1]?.readsPipe ? targetsOfInput(segments, segmentIndex + 1) : [];
  return [...teeTargets, ...segment.redirects, ...pipedTargets];
}

function directoryAfter(segment: Segment, directory: string): string {
  const [name, target] = commandWords(segment);
  return name === "cd" && target ? resolveFrom(directory, target) : directory;
}

function commandWords({ words }: Segment): string[] {
  const nameIndex = words.findIndex((word) => !COMMAND_PREFIX.test(word));
  return nameIndex === -1 ? [] : words.slice(nameIndex);
}

function resolveFrom(directory: string, path: string): string {
  return directory === "" || /^[/~$]/.test(path) ? path : `${directory}/${path}`;
}

function closesHeredoc(line: string, delimiter: string, stripsTabs: boolean): boolean {
  return (stripsTabs ? line.replace(/^\t+/, "") : line) === delimiter;
}

function unquote(word: string): string {
  return word.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'|\\(.)/g, (_match, double, single, escaped) => double ?? single ?? escaped);
}
