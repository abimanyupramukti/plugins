import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { COMPONENTS_CATALOG_PATH, buildComponentsCatalog } from "../core/components.mts";
import { COMPONENTS_CSS_PATH, TOKENS_CSS_PATH, buildComponentsCss, buildTokensCss } from "../core/tokens.mts";

await mkdir(dirname(TOKENS_CSS_PATH), { recursive: true });
await writeFile(TOKENS_CSS_PATH, await buildTokensCss(), "utf8");
await writeFile(COMPONENTS_CSS_PATH, await buildComponentsCss(), "utf8");
await writeFile(COMPONENTS_CATALOG_PATH, buildComponentsCatalog(), "utf8");
console.log(TOKENS_CSS_PATH);
console.log(COMPONENTS_CSS_PATH);
console.log(COMPONENTS_CATALOG_PATH);
