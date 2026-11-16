import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { TOKENS_CSS_PATH, buildTokensCss } from "../core/tokens.mts";

test("assets/tokens.css matches the tokens in the template (rebuild with scripts/build-tokens.mts)", async () => {
  assert.equal(await readFile(TOKENS_CSS_PATH, "utf8"), await buildTokensCss());
});

test("tokens.css carries the light and dark palettes, spacing and type", async () => {
  const css = await buildTokensCss();
  for (const token of ["--bg:", "--panel:", "--ink:", "--frame:", "--s1:", "--t-body:", "--mono:", "--code-kw:", "--marker:"]) {
    assert.ok(css.includes(token), token);
  }
  assert.match(css, /:root\[data-theme="dark"\] \{ --bg:/);
  assert.match(css, /@media \(prefers-color-scheme: dark\) \{\n  :root:not\(\[data-theme="light"\]\) \{ --bg:/);
  assert.match(css, /^@import url\("https:\/\/fonts\.googleapis\.com\//);
});
