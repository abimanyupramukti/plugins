// Shared helpers for the agent hook scripts. Hooks must never break a session, so every script
// exits 0 and reports problems on stderr only.

export type HookInput = Record<string, unknown>;

export async function readHookInput(): Promise<HookInput> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    return {};
  }
  const parsed: unknown = JSON.parse(raw);
  return typeof parsed === "object" && parsed !== null ? (parsed as HookInput) : {};
}

export function hookCwd(input: HookInput): string {
  return typeof input.cwd === "string" && input.cwd ? input.cwd : (process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
}

export async function runHook(name: string, body: () => Promise<void>): Promise<void> {
  try {
    await body();
  } catch (error) {
    console.error(`[workspace-harness] ${name} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exit(0);
}
