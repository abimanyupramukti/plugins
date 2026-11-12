import { readdir, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { activePlan } from "../../../core/checks.mts";
import { writePlanPage } from "../../../core/visualize.mts";

const here = dirname(fileURLToPath(import.meta.url));
const template = join(here, "..", "template.html");
const cwd = process.cwd();
const plan = process.argv[2] ? resolve(cwd, process.argv[2]) : ((await activePlan(cwd)) ?? (await newestPlan(cwd)));

if (!plan) {
  console.error("No plan found in .context/plans/. Pass a plan file path.");
  process.exit(1);
}

console.log(await writePlanPage(cwd, plan, template));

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
