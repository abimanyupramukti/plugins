// Copies core/ into each app integration that cannot import it directly. Paseo only bundles
// modules inside its plugin's client/, server/, and shared/ folders.
//
//   node scripts/sync-core.mts          write the copies
//   node scripts/sync-core.mts --check  exit 1 when a copy is missing or stale
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const coreDir = join(root, "core");
const targets = [join(root, "apps", "paseo", "server", "core")];
const header = "// Generated from plugins/workspace-harness/core by scripts/sync-core.mts. Edit the original.\n";

const check = process.argv.includes("--check");
const sources = (await readdir(coreDir)).filter((name) => name.endsWith(".mts")).sort();
const stale: string[] = [];

for (const target of targets) {
  if (!check) {
    await rm(target, { recursive: true, force: true });
    await mkdir(target, { recursive: true });
  }
  for (const name of sources) {
    const expected = header + (await readFile(join(coreDir, name), "utf8"));
    const path = join(target, name);
    if (check) {
      const actual = await readFile(path, "utf8").catch(() => null);
      if (actual !== expected) {
        stale.push(path);
      }
    } else {
      await writeFile(path, expected, "utf8");
    }
  }
  if (check) {
    const copies = await readdir(target).catch(() => [] as string[]);
    stale.push(...copies.filter((name) => !sources.includes(name)).map((name) => join(target, name)));
  }
}

if (check && stale.length > 0) {
  console.error(`core/ copies are out of date; run node scripts/sync-core.mts:\n${stale.join("\n")}`);
  process.exit(1);
}
console.log(check ? "core/ copies are up to date" : `Copied ${sources.length} core modules to ${targets.length} app(s)`);
