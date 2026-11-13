import { readFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { activePlan } from "../../../core/checks.mts";
import { writeAllDocuments, writeDocumentPage } from "../../../core/document-page.mts";
import { readDocumentHeader } from "../../../core/document.mts";
import { writePlanPage } from "../../../core/visualize.mts";

const cwd = process.cwd();
const [first, second] = process.argv.slice(2);

if (first === "--all") {
  await buildAll(second);
} else {
  const target = first ? resolve(cwd, first) : ((await activePlan(cwd)) ?? (await newestPlan(cwd)));
  if (!target) {
    console.error("No plan found in .context/plans/. Pass a plan or document file path.");
    process.exit(1);
  }
  await buildOne(target);
}

async function buildOne(target: string): Promise<void> {
  try {
    if (readDocumentHeader(await readFile(target, "utf8"))) {
      printBuilt(await writeDocumentPage(target));
    } else {
      console.log(await writePlanPage(cwd, target));
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

async function buildAll(directory: string | undefined): Promise<void> {
  if (!directory) {
    console.error("Usage: visualize.mts --all <folder>");
    process.exit(1);
  }
  const { built, failed } = await writeAllDocuments(resolve(cwd, directory));
  built.forEach(printBuilt);
  failed.forEach((failure) => console.error(`FAILED ${failure.message}`));
  console.log(`${built.length} built, ${failed.length} failed`);
  process.exit(failed.length > 0 ? 1 : 0);
}

function printBuilt(built: { path: string; warnings: string[] }): void {
  console.log(built.path);
  built.warnings.forEach((warning) => console.error(`warning: ${warning}`));
}

async function newestPlan(root: string): Promise<string | null> {
  const dir = join(root, ".context", "plans");
  let names: string[];
  try {
    names = (await readdir(dir)).filter((name) => name.endsWith(".md"));
  } catch {
    return null;
  }
  const dated = await Promise.all(names.map(async (name: string) => ({ path: join(dir, name), mtime: (await stat(join(dir, name))).mtimeMs })));
  return dated.sort((a, b) => b.mtime - a.mtime)[0]?.path ?? null;
}
