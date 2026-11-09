// Read-only: reports which agents and apps exist on this machine and which workspace-harness
// targets are already installed. Prints JSON. Run with `node detect.mts`.
import { execFile } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const MARKETPLACE = "abimanyupramukti-plugins";
const PLUGIN_ID = `workspace-harness@${MARKETPLACE}`;

async function marketplaceListsHarness(): Promise<boolean | null> {
  const path = join(homedir(), ".claude", "plugins", "marketplaces", MARKETPLACE, ".claude-plugin", "marketplace.json");
  try {
    const catalog = JSON.parse(await readFile(path, "utf8"));
    return Array.isArray(catalog.plugins) && catalog.plugins.some((plugin: { name?: string }) => plugin.name === "workspace-harness");
  } catch {
    return null;
  }
}

async function output(command: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await run(command, args, { timeout: 20_000 });
    return stdout;
  } catch {
    return null;
  }
}

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function findApp(names: string[]): Promise<string | null> {
  for (const dir of ["/Applications", join(homedir(), "Applications")]) {
    for (const name of names) {
      const path = join(dir, `${name}.app`);
      if (await exists(path)) {
        return path;
      }
    }
  }
  return null;
}

async function claudeTarget() {
  const version = await output("claude", ["--version"]);
  if (version === null) {
    return { available: false };
  }
  const list = (await output("claude", ["plugin", "list"])) ?? "";
  const marketplaces = (await output("claude", ["plugin", "marketplace", "list"])) ?? "";
  const marketplaceAdded = marketplaces.includes(MARKETPLACE);
  return {
    available: true,
    version: version.trim(),
    marketplaceAdded,
    // The marketplace copy Claude Code installs from; it lags until the plugin reaches main.
    harnessInMarketplace: marketplaceAdded ? await marketplaceListsHarness() : null,
    harnessInstalled: list.includes(PLUGIN_ID),
  };
}

async function codexTarget() {
  const version = await output("codex", ["--version"]);
  if (version === null) {
    return { available: false };
  }
  const list = (await output("codex", ["plugin", "list"])) ?? "";
  return { available: true, version: version.trim(), harnessInstalled: list.includes(PLUGIN_ID) };
}

const [claude, codex, conductor, supacode] = await Promise.all([
  claudeTarget(),
  codexTarget(),
  findApp(["Conductor"]),
  findApp(["supacode", "Supacode"]),
]);

console.log(
  JSON.stringify(
    {
      node: process.version,
      agents: { claude, codex },
      apps: {
        conductor: conductor ? { available: true, app: conductor } : { available: false },
        supacode: supacode ? { available: true, app: supacode } : { available: false },
      },
    },
    null,
    2,
  ),
);
