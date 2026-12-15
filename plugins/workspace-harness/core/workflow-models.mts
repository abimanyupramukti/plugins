interface Token {
  kind: "name" | "punctuator" | "literal" | "string";
  value: string;
}

const INHERIT_MARKER = "// model: inherit on purpose";
const COMMENT = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y;
const STRING = /(["'])((?:\\[\s\S]|(?!\1)[^\\\n])*)\1?/y;
const NAME = /[A-Za-z_$][\w$]*/y;
const NUMBER = /\d[\w.]*/y;
const REGEX = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;
const PUNCTUATOR = /\.\.\.|\?\.|\S/y;
const OPENERS: ReadonlySet<string> = new Set(["(", "[", "{"]);
const CLOSERS: ReadonlySet<string> = new Set([")", "]", "}"]);
const KEYWORDS_BEFORE_EXPRESSION: ReadonlySet<string> = new Set(["return", "typeof", "case", "in", "of", "await", "yield", "else", "do", "throw"]);

export function hasAgentCallWithoutModel(script: string): boolean {
  if (script.includes(INHERIT_MARKER)) {
    return false;
  }
  const tokens: Token[] = [];
  tokenize(script, 0, tokens);
  return tokens.some((token, index) => {
    if (!isAgentCall(tokens, token, index)) {
      return false;
    }
    const callArguments = splitGroup(tokens, index + 1);
    return callArguments !== null && lacksModel(callArguments);
  });
}

function isAgentCall(tokens: readonly Token[], token: Token, index: number): boolean {
  const previous = tokens[index - 1]?.value;
  return token.kind === "name" && token.value === "agent" && isPunctuator(tokens[index + 1], "(") && ![".", "?.", "function"].includes(previous ?? "");
}

function lacksModel(callArguments: readonly Token[][]): boolean {
  if (callArguments.some(isSpread)) {
    return false;
  }
  const options = callArguments[1];
  if (!options || (options.length === 1 && ["undefined", "null"].includes(options[0].value))) {
    return true;
  }
  if (!isPunctuator(options[0], "{")) {
    return false;
  }
  const properties = splitGroup(options, 0) ?? [];
  return !properties.some((property) => isSpread(property) || isModelProperty(property));
}

function isSpread(tokens: readonly Token[]): boolean {
  return isPunctuator(tokens[0], "...");
}

function isModelProperty([key, separator]: readonly Token[]): boolean {
  return (key.kind === "name" || key.kind === "string") && key.value === "model" && (!separator || isPunctuator(separator, ":"));
}

function isPunctuator(token: Token | undefined, value: string): boolean {
  return token?.kind === "punctuator" && token.value === value;
}

function splitGroup(tokens: readonly Token[], openIndex: number): Token[][] | null {
  const parts: Token[][] = [[]];
  let depth = 0;
  for (let index = openIndex; index < tokens.length; index += 1) {
    const token = tokens[index];
    const isBracket = token.kind === "punctuator";
    if (isBracket && CLOSERS.has(token.value)) {
      depth -= 1;
      if (depth === 0) {
        return parts.filter((part) => part.length > 0);
      }
    }
    if (depth === 1 && isPunctuator(token, ",")) {
      parts.push([]);
    } else if (depth > 0) {
      parts.at(-1)!.push(token);
    }
    if (isBracket && OPENERS.has(token.value)) {
      depth += 1;
    }
  }
  return null;
}

function tokenize(source: string, from: number, tokens: Token[]): number {
  let index = from;
  let braceDepth = 0;
  const match = (pattern: RegExp): RegExpExecArray | null => {
    pattern.lastIndex = index;
    return pattern.exec(source);
  };
  const emit = (kind: Token["kind"], value: string) => tokens.push({ kind, value });

  while (index < source.length) {
    const character = source[index];
    let found: RegExpExecArray | null;
    if (/\s/.test(character)) {
      index += 1;
    } else if ((found = match(COMMENT))) {
      index += found[0].length;
    } else if (character === "`") {
      emit("literal", character);
      index = tokenizeTemplate(source, index + 1, tokens);
    } else if ((found = match(STRING))) {
      emit("string", found[2]);
      index += found[0].length;
    } else if ((found = match(NAME))) {
      emit("name", found[0]);
      index += found[0].length;
    } else if ((found = match(NUMBER) ?? (startsExpression(tokens.at(-1)) ? match(REGEX) : null))) {
      emit("literal", found[0]);
      index += found[0].length;
    } else {
      const value = match(PUNCTUATOR)![0];
      if (value === "}" && braceDepth === 0 && from > 0) {
        return index;
      }
      braceDepth += value === "{" ? 1 : value === "}" ? -1 : 0;
      emit("punctuator", value);
      index += value.length;
    }
  }
  return source.length;
}

function tokenizeTemplate(source: string, from: number, tokens: Token[]): number {
  let index = from;
  while (index < source.length && source[index] !== "`") {
    if (source[index] === "\\") {
      index += 2;
    } else if (source.startsWith("${", index)) {
      tokens.push({ kind: "punctuator", value: "(" });
      index = tokenize(source, index + 2, tokens) + 1;
      tokens.push({ kind: "punctuator", value: ")" });
    } else {
      index += 1;
    }
  }
  return index + 1;
}

function startsExpression(previous: Token | undefined): boolean {
  if (!previous) {
    return true;
  }
  if (previous.kind === "name") {
    return KEYWORDS_BEFORE_EXPRESSION.has(previous.value);
  }
  return previous.kind === "punctuator" && !CLOSERS.has(previous.value);
}
