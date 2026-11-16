# Check examples

Short starting points. The paths and file lists below are examples: replace
them with the project's real stylesheet, component files and folders. If the
project has no test suite yet, put the test at `test/rules.test.ts` (or
`.mjs`) and run it with `node --test`; add an `npm test` script when there is
a `package.json`.

## Web: static rule test (Node test runner)

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const allow = JSON.parse(readFileSync("test/rules-allowlist.json", "utf8")) as Record<string, string>;
const pages = readdirSync("src/pages").filter((f) => f.endsWith(".ts"));
const componentFiles = new Set(["ui.ts", "layout.ts", "gallery.ts"]);

test("screens compose components; only component files write class=", () => {
  for (const file of pages) {
    if (componentFiles.has(file) || allow[`src/pages/${file}`]) continue;
    const source = readFileSync(join("src/pages", file), "utf8");
    assert.doesNotMatch(source, /class="/, `${file} writes class=; add a component to ui.ts`);
  }
});

test("no raw colours outside the :root token block", () => {
  const css = readFileSync("public/static/app.css", "utf8");
  const outsideRoot = css.replace(/:root\s*{[^}]*}/, "");
  assert.doesNotMatch(outsideRoot, /#[0-9a-f]{3,8}\b|rgb\(/i, "use a var(--token)");
});
```

`test/rules-allowlist.json`: `{ "public/logo.svg": "artwork colours" }`.

## Swift: SwiftLint custom rule

```yaml
custom_rules:
  no_comments:
    name: "No comments"
    regex: '(//(?!\s*MARK: )|/\*)'
    match_kinds: [comment, doccomment]
    message: "Put intent in names; rationale goes in docs/"
    severity: error
  no_raw_colors:
    name: "Colours come from tokens"
    regex: 'Color\(\s*(red:|\.sRGB|hex:)'
    excluded: ".*/Design/Tokens\\.swift"
    message: "Use a design-system colour token"
    severity: error
```

Exceptions: `excluded:` paths, each with the reason noted in `docs/`.

## Prove the check works

Add a deliberately broken line, run the check, see it fail, remove the line.
