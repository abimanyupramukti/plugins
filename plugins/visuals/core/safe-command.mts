const SHELL_SYNTAX_WITH_SIDE_EFFECTS = /[;<>`$()\n]/;
const SEGMENT_SEPARATORS = /&&|\|\||\|/;

const READ_ONLY_PROGRAMS = new Set(["grep", "test", "[", "cat", "head", "tail", "wc", "diff", "cmp", "ls", "jq", "stat", "file", "true", "false"]);
const READ_ONLY_GIT_SUBCOMMANDS = new Set(["diff", "status", "log", "show", "ls-files", "grep", "rev-parse", "cat-file", "merge-base", "describe"]);
const WRITING_FIND_ACTIONS = new Set(["-exec", "-execdir", "-ok", "-okdir", "-delete", "-fprint", "-fprint0", "-fprintf", "-fls"]);
const TEST_RUNNERS = new Set(["npm", "pnpm", "yarn"]);

export function isReadOnlyCommand(command: string): boolean {
  if (SHELL_SYNTAX_WITH_SIDE_EFFECTS.test(command)) {
    return false;
  }
  const segments = command.split(SEGMENT_SEPARATORS).map((segment) => segment.trim());
  return segments.length > 0 && segments.every(isReadOnlySegment);
}

function isReadOnlySegment(segment: string): boolean {
  if (!segment || segment.includes("&")) {
    return false;
  }
  const [program = "", ...args] = segment.split(/\s+/);
  if (READ_ONLY_PROGRAMS.has(program)) {
    return true;
  }
  if (program === "find") {
    return !args.some((arg) => WRITING_FIND_ACTIONS.has(arg));
  }
  if (program === "git") {
    return READ_ONLY_GIT_SUBCOMMANDS.has(args[0] ?? "") && !args.some((arg) => arg.startsWith("--output"));
  }
  if (program === "node") {
    return args[0] === "--test";
  }
  if (TEST_RUNNERS.has(program)) {
    return args.length === 1 && args[0] === "test";
  }
  if (program === "claude") {
    return args[0] === "plugin" && args[1] === "validate";
  }
  return false;
}
