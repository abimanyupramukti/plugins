const STRING_COMMENT_OR_REGEX =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\\n])*'|"(?:\\[\s\S]|[^"\\\n])*"|(?<=(?:^|[(,=:[!&|?{};])\s*)\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;
const AGENT_CALL = /(?<![\w$.])(?<!\bfunction\s+)agent\s*\(/g;
const MODEL_KEY = /[{,]\s*model\s*(?=[:,}])/;

export function countAgentCalls(script: string): { calls: number; withoutModel: number } {
  const code = maskLiterals(script);
  const counts = { calls: 0, withoutModel: 0 };
  for (const match of code.matchAll(AGENT_CALL)) {
    counts.calls += 1;
    if (!MODEL_KEY.test(ownOptionText(code, match.index + match[0].length))) counts.withoutModel += 1;
  }
  return counts;
}

function maskLiterals(script: string): string {
  let masked = "";
  let index = 0;
  while (index < script.length) {
    const end = script[index] === "`" ? templateEnd(script, index) : literalEnd(script, index);
    if (end === index) masked += script[index++];
    else {
      masked += '""';
      index = end;
    }
  }
  return masked;
}

function literalEnd(script: string, start: number): number {
  STRING_COMMENT_OR_REGEX.lastIndex = start;
  return STRING_COMMENT_OR_REGEX.test(script) ? STRING_COMMENT_OR_REGEX.lastIndex : start;
}

function templateEnd(script: string, start: number): number {
  let index = start + 1;
  while (index < script.length) {
    if (script[index] === "\\") index += 2;
    else if (script[index] === "`") return index + 1;
    else if (script.startsWith("${", index)) index = interpolationEnd(script, index + 2);
    else index += 1;
  }
  return script.length;
}

function interpolationEnd(script: string, start: number): number {
  let depth = 1;
  let index = start;
  while (index < script.length && depth > 0) {
    const end = script[index] === "`" ? templateEnd(script, index) : literalEnd(script, index);
    if (end !== index) {
      index = end;
      continue;
    }
    if (script[index] === "{") depth += 1;
    if (script[index] === "}") depth -= 1;
    index += 1;
  }
  return index;
}

function ownOptionText(code: string, start: number): string {
  let parentheses = 1;
  let braces = 0;
  let options = "";
  for (let index = start; index < code.length && parentheses > 0; index += 1) {
    const character = code[index];
    if (character === "(") parentheses += 1;
    if (character === ")") parentheses -= 1;
    if (character === "{") braces += 1;
    if (braces === 1) options += character;
    if (character === "}") braces -= 1;
  }
  return options;
}
