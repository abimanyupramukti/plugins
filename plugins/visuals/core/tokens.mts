import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE_DIR = join(PLUGIN_DIR, "template");
export const TOKENS_CSS_PATH = join(PLUGIN_DIR, "assets", "tokens.css");

const STYLE_BLOCK = /<style>([\s\S]*?)<\/style>/;
const FONT_LINK = /<link href="(https:\/\/fonts\.googleapis\.com\/[^"]+)" rel="stylesheet">/;
const THEME_MEDIA = /^@media \(prefers-color-scheme: dark\)$/;

interface CssRule {
  prelude: string;
  body: string;
}

export async function buildTokensCss(): Promise<string> {
  const shell = await readFile(join(TEMPLATE_DIR, "core.html"), "utf8");
  const componentDir = join(TEMPLATE_DIR, "components");
  const componentNames = (await readdir(componentDir)).filter((name) => name.endsWith(".css")).sort();
  const components = await Promise.all(componentNames.map((name) => readFile(join(componentDir, name), "utf8")));
  const fontUrl = FONT_LINK.exec(shell)?.[1];
  const sources = [STYLE_BLOCK.exec(shell)?.[1] ?? "", ...components];
  const rules = sources.flatMap((css) => topLevelRules(css).filter(isTokenRule)).map(formatRule);
  return [...(fontUrl ? [`@import url("${fontUrl}");`, ""] : []), ...rules].join("\n") + "\n";
}

function isTokenRule({ prelude, body }: CssRule): boolean {
  if (prelude.startsWith(":root")) {
    return true;
  }
  return THEME_MEDIA.test(prelude) && topLevelRules(body).every((inner) => inner.prelude.startsWith(":root"));
}

function formatRule({ prelude, body }: CssRule): string {
  if (prelude.startsWith("@media")) {
    const inner = topLevelRules(body).map((rule) => `  ${rule.prelude} { ${declarations(rule.body)} }`);
    return `${prelude} {\n${inner.join("\n")}\n}`;
  }
  return `${prelude} { ${declarations(body)} }`;
}

function declarations(body: string): string {
  return body
    .split(";")
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter((part) => part.length > 0)
    .map((part) => `${part};`)
    .join(" ");
}

function topLevelRules(css: string): CssRule[] {
  const rules: CssRule[] = [];
  let depth = 0;
  let preludeStart = 0;
  let bodyStart = 0;
  for (let index = 0; index < css.length; index += 1) {
    const char = css[index];
    if (char === "{") {
      if (depth === 0) {
        bodyStart = index + 1;
      }
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        const prelude = css.slice(preludeStart, bodyStart - 1).trim().replace(/\s+/g, " ");
        rules.push({ prelude, body: css.slice(bodyStart, index) });
        preludeStart = index + 1;
      }
    }
  }
  return rules;
}
