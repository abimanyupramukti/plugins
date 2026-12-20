import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "template");

const DOCUMENT_STYLES = ["marker", "doc", "code", "diagram", "quiz", "gallery", "evidence", "table", "placeholder", "metric", "bars", "explain", "print"];
const PLAN_SCRIPTS = ["sidebars.js", "plan.js"];
const DOCUMENT_SCRIPTS = ["core.js", "sidebars.js", "quiz.js", "gallery.js", "viewer.js", "explain.js", "doc.js"];

interface TemplateParts {
  mark: string;
  componentStyles: string;
  page: string;
  script: string;
}

export async function assemblePlanTemplate(): Promise<string> {
  const [page, scripts] = await Promise.all([readPart("plan.html"), Promise.all(PLAN_SCRIPTS.map(readPart))]);
  return fillShell({ mark: "plan", componentStyles: "", page, script: scripts.join("") });
}

export async function assembleDocumentTemplate(): Promise<string> {
  const [page, styles, scripts] = await Promise.all([
    readPart("doc.html"),
    Promise.all(DOCUMENT_STYLES.map((name) => readPart(join("components", `${name}.css`)))),
    Promise.all(DOCUMENT_SCRIPTS.map(readPart)),
  ]);
  return fillShell({ mark: "", componentStyles: styles.join(""), page, script: scripts.join("") });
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
