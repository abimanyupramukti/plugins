import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "visualize", "template");

interface TemplateParts {
  mark: string;
  componentStyles: string;
  page: string;
  script: string;
}

export async function assemblePlanTemplate(): Promise<string> {
  const [page, script] = await Promise.all([readPart("plan.html"), readPart("plan.js")]);
  return fillShell({ mark: "plan", componentStyles: "", page, script });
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
