const SECONDS_PER_UNIT: Record<string, number> = { "": 1, s: 1, m: 60, h: 3600, d: 86400 };
const HEREDOC_BODY = /(<<-?[ \t]*(["']?)([A-Za-z_]\w*)\2[^\n]*)\n[\s\S]*?\n[ \t]*\3[ \t]*(?=\n|$)/g;
const QUOTED_OR_COMMENT = /\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"|(?<=^|[\s;&|(])#[^\n]*/g;
const COMMAND_WORD = /(?<=(?:^|[;&|\n({]|\b(?:do|then|else|while|until|if)[ \t])[ \t]*)(?:(?:\/usr)?\/bin\/)?(while|until|for|done|sleep)\b(?:[ \t]+(\d+(?:\.\d+)?)([smhd]?)(?![\w.]))?/g;
const LOOP_OPENERS = new Set(["while", "until", "for"]);

export type ShellSleeps = {
  count: number;
  seconds: number;
  pollsInLoop: boolean;
};

export function withoutHeredocs(command: string): string {
  return command.replace(HEREDOC_BODY, "$1");
}

export function inspectSleeps(command: string): ShellSleeps {
  const code = withoutHeredocs(command).replace(QUOTED_OR_COMMENT, '""');
  const sleeps: ShellSleeps = { count: 0, seconds: 0, pollsInLoop: false };
  let loopDepth = 0;
  for (const [, word, duration, unit] of code.matchAll(COMMAND_WORD)) {
    if (LOOP_OPENERS.has(word)) loopDepth += 1;
    else if (word === "done") loopDepth = Math.max(0, loopDepth - 1);
    else {
      if (loopDepth > 0) sleeps.pollsInLoop = true;
      if (duration !== undefined) {
        sleeps.count += 1;
        sleeps.seconds += Number(duration) * SECONDS_PER_UNIT[unit];
      }
    }
  }
  return sleeps;
}
