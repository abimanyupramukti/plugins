import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "visualize", "template");

export async function loadTemplateScripts<Exports extends Record<string, unknown>>(files: string[], names: string[]): Promise<Exports> {
  const sources = await Promise.all(files.map((file) => readFile(join(TEMPLATE_DIR, file), "utf8")));
  return new Function(`${sources.join("\n")}\nreturn { ${names.join(", ")} };`)() as Exports;
}
