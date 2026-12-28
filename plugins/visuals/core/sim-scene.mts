import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext, Script } from "node:vm";

const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "template");
const KIT_SOURCE = readFileSync(join(TEMPLATE_DIR, "sim-kit.js"), "utf8");
const REHEARSAL_SOURCE = readFileSync(join(TEMPLATE_DIR, "..", "core", "sim-rehearsal.js"), "utf8");
const OUTSIDE_THE_KIT = /\b(document|window|globalThis|process|constructor|fetch|XMLHttpRequest|import|require|eval|Function|setTimeout|setInterval|requestAnimationFrame|localStorage|Date|innerHTML|style|setAttribute|classList|ownerDocument)\b|Math\.random/;
const QUOTED = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;
const TIMEOUT_MS = 2000;

export interface SimRehearsal {
  parts: Set<string>;
  lengths: Map<string, number>;
}

type Outcome = { error: string } | { parts: string[]; lengths: [string, number | null][] };

export function rehearseScene(source: string, modes: string[], reads: number): SimRehearsal {
  checkSceneWords(source);
  const context = createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  const program = `${KIT_SOURCE}\n${REHEARSAL_SOURCE}\nrehearse(() => (${source}\n), ${JSON.stringify(modes)}, ${reads});`;
  const outcome = JSON.parse(String(new Script(program).runInContext(context, { timeout: TIMEOUT_MS }))) as Outcome;
  if ("error" in outcome) {
    throw new Error(outcome.error);
  }
  return { parts: new Set(outcome.parts), lengths: new Map(outcome.lengths.map(([mode, length]) => [mode, length ?? Infinity])) };
}

function checkSceneWords(source: string): void {
  for (const [index, line] of source.split("\n").entries()) {
    const outside = OUTSIDE_THE_KIT.exec(line.replace(QUOTED, '""'));
    if (outside) {
      throw new Error(`line ${index + 1} uses ${outside[0]}; a scene draws only with the kit and depends only on the time and the mode`);
    }
  }
}
