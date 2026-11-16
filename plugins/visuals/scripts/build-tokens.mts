import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { TOKENS_CSS_PATH, buildTokensCss } from "../core/tokens.mts";

await mkdir(dirname(TOKENS_CSS_PATH), { recursive: true });
await writeFile(TOKENS_CSS_PATH, await buildTokensCss(), "utf8");
console.log(TOKENS_CSS_PATH);
