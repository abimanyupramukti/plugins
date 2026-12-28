import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "template");

const BLOCK_STYLES = ["layout", "marker", "doc", "code", "diagram", "quiz", "gallery", "evidence", "table", "placeholder", "metric", "bars", "explain", "sim", "print"];
const BLOCK_SCRIPTS = ["core.js", "sidebars.js", "quiz.js", "gallery.js", "viewer.js", "explain.js", "sim-kit.js", "sim.js", "blocks.js"];

interface TemplateParts {
  mark: string;
  componentStyles: string;
  page: string;
  script: string;
}

export function assemblePlanTemplate(): Promise<string> {
  return assembleTemplate("plan", "plan");
}

export function assembleDocumentTemplate(): Promise<string> {
  return assembleTemplate("doc", "");
}

async function assembleTemplate(name: "plan" | "doc", mark: string): Promise<string> {
  const [page, styles, scripts] = await Promise.all([
    readPart(`${name}.html`),
    Promise.all(BLOCK_STYLES.map((style) => readPart(join("components", `${style}.css`)))),
    Promise.all([...BLOCK_SCRIPTS, `${name}.js`].map(readPart)),
  ]);
  return fillShell({ mark, componentStyles: styles.join(""), page, script: scripts.join("") });
}

async function fillShell(parts: TemplateParts): Promise<string> {
  const shell = await readPart("core.html");
  return shell
    .replace("__MARK__", () => parts.mark)
    .replace("__COMPONENT_STYLES__", () => parts.componentStyles)
    .replace("__PAGE__", () => parts.page)
    .replace("__SCRIPT__", () => parts.script);
}

function readPart(name: string): Promise<string> {
  return readFile(join(TEMPLATE_DIR, name), "utf8");
}
