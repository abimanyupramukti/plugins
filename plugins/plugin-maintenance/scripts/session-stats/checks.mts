import { withoutHeredocs } from "./shell.mts";

const FLAGS = String.raw`(?: -{1,2}[\w-]+(?:[= ][\w./@*-]+)?)*?`;
const RUNNERS = [
  String.raw`xcodebuild|xq run|swift (?:build|test|run)|devicectl|agent-device|xctrace`,
  String.raw`simctl (?:launch|io|openurl|install|spawn)`,
  String.raw`gradlew|cargo (?:build|test|check|clippy|run)|go (?:build|test|vet)|docker build`,
  String.raw`(?:make|just)(?: [\w-]+)* [\w-]*(?:test|build|check|lint)`,
  String.raw`(?:pnpm|npm|yarn|bun|vp)${FLAGS}(?: run)?${FLAGS} [\w:-]*(?:test|build|check|lint|typecheck)`,
  String.raw`vitest|jest|eslint|tsc|playwright|node --test|claude plugin eval`,
  String.raw`pytest|unittest|ruff|mypy|ffmpeg`,
].join("|");
const CHECK_RUNNER = new RegExp(String.raw`(?<![\w-])(?:${RUNNERS})(?![\w-])`);
const CHECK_SCRIPT = /(?:^|[\s/;&|])(?:[\w-]*[-_])?(?:build|test|tests|check|verify|film|shot)(?:[-_][\w-]*)?\.(?:sh|zsh|py|m?[jt]s)\b/;
const QUOTED = /'[^']*'|"(?:\\[\s\S]|[^"\\])*"/g;
const MULTI_WORD = /\s/;
const COMMAND_START = /&&|\|\||[;|\n]/;
const NOT_A_CHECK =
  /^\s*(?:(?:cat|head|tail|sed|grep|rg|ls|wc|git|gh|echo|find|chmod|cp|mv|rm|cd|which|brew)\b|(?:pip3?|npm|pnpm|yarn|bun|uv)(?: pip)? (?:install|add|i)\b)/;

export function isCheck(command: string): boolean {
  return withoutProse(withoutHeredocs(command))
    .split(COMMAND_START)
    .some((part) => !NOT_A_CHECK.test(part) && (CHECK_RUNNER.test(part) || CHECK_SCRIPT.test(part)));
}

function withoutProse(command: string): string {
  return command.replace(QUOTED, (quoted) => (MULTI_WORD.test(quoted) ? '""' : quoted.slice(1, -1)));
}
