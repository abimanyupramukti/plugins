// Generated from plugins/workspace-harness/core by scripts/sync-core.mts. Edit the original.
import { access, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/** A skill named as `<plugin>:<skill>`, resolved to its installed SKILL.md. */
export interface ResolvedSkill {
  name: string;
  path: string;
}

const INSTALLED_PLUGINS_PATH = join(homedir(), ".claude", "plugins", "installed_plugins.json");
const MARKETPLACE = "abimanyupramukti-plugins";

/**
 * Resolves skills through Claude Code's installed plugin record, so the path follows the
 * installed version. Skills whose plugin or SKILL.md is missing are left out.
 */
export async function resolveSkills(names: readonly string[]): Promise<Map<string, ResolvedSkill>> {
  const installPaths = await readInstallPaths();
  const resolved = await Promise.all(
    names.map(async (name): Promise<ResolvedSkill | null> => {
      const [plugin, skill] = name.split(":");
      const installPath = plugin && skill ? installPaths.get(`${plugin}@${MARKETPLACE}`) : undefined;
      if (!installPath) {
        return null;
      }
      const path = join(installPath, "skills", skill, "SKILL.md");
      return (await exists(path)) ? { name, path } : null;
    }),
  );
  return new Map(resolved.filter((skill) => skill !== null).map((skill) => [skill.name, skill]));
}

async function readInstallPaths(): Promise<Map<string, string>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(INSTALLED_PLUGINS_PATH, "utf8"));
  } catch {
    return new Map();
  }
  const plugins = isRecord(parsed) && isRecord(parsed.plugins) ? parsed.plugins : {};
  const installPaths = new Map<string, string>();
  for (const [id, installs] of Object.entries(plugins)) {
    const userInstall = Array.isArray(installs)
      ? installs.find((install) => isRecord(install) && typeof install.installPath === "string")
      : undefined;
    if (isRecord(userInstall) && typeof userInstall.installPath === "string") {
      installPaths.set(id, userInstall.installPath);
    }
  }
  return installPaths;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
