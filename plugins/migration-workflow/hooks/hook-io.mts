import { spawn } from "node:child_process";

export type HookInput = Record<string, unknown>;

export interface CommandResult {
  code: number | null;
  stdout: string;
  output: string;
}

const COMMAND_TIMEOUT_MS = 20_000;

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

export function run(file: string, args: readonly string[], cwd: string, input = ""): Promise<CommandResult> {
  return new Promise((resolve) => {
    const child = spawn(file, args, { cwd, timeout: COMMAND_TIMEOUT_MS, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      output += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString("utf8")));
    child.stdin.on("error", () => undefined);
    child.on("error", () => resolve({ code: null, stdout, output }));
    child.on("close", (code) => resolve({ code, stdout, output }));
    child.stdin.end(input);
  });
}

export async function runOrThrow(file: string, args: readonly string[], cwd: string): Promise<string> {
  const result = await run(file, args, cwd);
  if (result.code !== 0) {
    throw new Error(`${file} ${args.join(" ")} exited with ${result.code}`);
  }
  return result.stdout;
}

export async function runHook(name: string, body: () => Promise<void>): Promise<void> {
  try {
    await body();
  } catch (error) {
    console.error(`[migration-workflow] ${name} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exit(0);
}
