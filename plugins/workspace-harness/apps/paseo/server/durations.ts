// How long builds and test runs usually take, so a running one can show how long it has left.
// Nothing in xcodebuild's output says how much work remains, so the estimate is the median of the
// last few successful runs of the same command in the same project, learned from the transcripts
// the Progress tab already reads. History lives in memory and starts over when the plugin restarts.

/** How many recent runs the estimate is taken from. */
const RECENT_RUNS = 5;
/** Runs shorter than this are not worth estimating, such as a build with nothing to compile. */
const MIN_DURATION_MS = 20_000;

interface Run {
  id: string;
  endedAtMs: number;
  durationMs: number;
}

const history = new Map<string, Run[]>();

/**
 * What makes two commands the same long task: the tool and action, plus what picks the work, such as
 * an xcodebuild scheme, simulator OS and `-only-testing` filter. Null for commands that aren't a
 * build or test run. The tool must be the command run, so `pgrep xcodebuild` is not a build.
 */
export function longTaskKey(command: string | null): string | null {
  if (!command) {
    return null;
  }
  const flat = command.replace(/\\\n/g, " ").replace(/\s+/g, " ");
  const xcodebuild = commandAt(flat, "xcodebuild");
  if (xcodebuild !== null) {
    const actions = xcodebuild.match(/(?<=\s|^)(?:build-for-testing|test-without-building|build|test|archive|analyze)(?=\s|$)/g) ?? ["build"];
    const scheme = /-scheme\s+("[^"]+"|'[^']+'|\S+)/.exec(xcodebuild)?.[1]?.replace(/["']/g, "") ?? "";
    const os = /OS=([\d.]+)/.exec(xcodebuild)?.[1] ?? "";
    const only = [...xcodebuild.matchAll(/-only-testing:?\s*("[^"]+"|\S+)/g)].map((match) => match[1]).join(",");
    return ["xcodebuild", [...new Set(actions)].join("+"), scheme, os, only].join(" ").trim();
  }
  for (const [tool, pattern] of TOOL_PATTERNS) {
    const rest = commandAt(flat, tool);
    const action = rest === null ? null : pattern.exec(rest);
    if (action) {
      return `${tool} ${action[0].trim()}`;
    }
  }
  return null;
}

const TOOL_PATTERNS: [string, RegExp][] = [
  ["swift", /^\s*(?:build|test)(?:\s+--filter\s+\S+)?/],
  ["npm", /^\s*(?:run\s+)?(?:build|test)\S*/],
  ["pnpm", /^\s*(?:run\s+)?(?:build|test)\S*/],
  ["yarn", /^\s*(?:run\s+)?(?:build|test)\S*/],
  ["cargo", /^\s*(?:build|test)/],
  ["go", /^\s*(?:build|test)/],
  ["./gradlew", /^\s*\w+/],
  ["gradle", /^\s*\w+/],
];

/** The arguments of `tool` when it is run as a command in `command`, or null when it isn't. */
function commandAt(command: string, tool: string): string | null {
  const escaped = tool.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const match = new RegExp(`(?:^|[;&|(]\\s*|\\b(?:time|exec|env(?:\\s+\\S+=\\S+)*)\\s+)(?:\\S+=\\S+\\s+)*${escaped}(?=\\s|$)`).exec(command);
  if (!match) {
    return null;
  }
  // Only this command's own arguments, up to the next command or pipe.
  return command.slice(match.index + match[0].length).split(/\s(?:&&|\|\|?|;)\s/)[0] ?? "";
}

/** Records a finished successful run; the same run seen again on a later read is kept once. */
export function recordRun(scope: string, command: string | null, id: string, startedAt: string | null, endedAt: string | null): void {
  const key = longTaskKey(command);
  if (!key) {
    return;
  }
  const startMs = startedAt ? Date.parse(startedAt) : NaN;
  const endMs = endedAt ? Date.parse(endedAt) : NaN;
  const durationMs = endMs - startMs;
  if (Number.isNaN(durationMs) || durationMs < MIN_DURATION_MS) {
    return;
  }
  const name = `${scope}\u0000${key}`;
  const runs = history.get(name) ?? [];
  if (runs.some((run) => run.id === id)) {
    return;
  }
  runs.push({ id, endedAtMs: endMs, durationMs });
  runs.sort((a, b) => a.endedAtMs - b.endedAtMs);
  history.set(name, runs.slice(-RECENT_RUNS));
}

/** The median of the recent successful runs of the same task, or null with no history. */
export function typicalDuration(scope: string, command: string | null): number | null {
  const key = longTaskKey(command);
  const runs = key ? history.get(`${scope}\u0000${key}`) : undefined;
  if (!runs || runs.length === 0) {
    return null;
  }
  const sorted = runs.map((run) => run.durationMs).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? null) : Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2);
}
