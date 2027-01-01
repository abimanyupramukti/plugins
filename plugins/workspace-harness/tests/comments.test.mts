import assert from "node:assert/strict";
import { test } from "node:test";
import { findBannedComments } from "../core/comments.mts";

function bannedLines(filePath: string, newText: string, previousText = ""): string[] {
  return findBannedComments(filePath, newText, previousText).map(({ line }) => line);
}

const rejected: ReadonlyArray<readonly [string, string, string]> = [
  ["full-line comment", "A.swift", "// Loads the user\nfunc load() {}"],
  ["doc comment", "A.swift", "/// Returns the total\nvar total: Int"],
  ["trailing comment", "A.swift", "let retries = 3 // retry three times"],
  ["trailing doc comment", "A.swift", "case idle ///< nothing loaded"],
  ["trailing comment after a string", "a.ts", 'const url = "https://example.com"; // the API host'],
  ["trailing comment after a template literal", "a.ts", "const label = `${count} items` // shown in header"],
  ["inline block comment", "a.ts", "render(/* animated */ true)"],
  ["JSDoc block", "a.ts", "/**\n * Adds numbers.\n */\nexport const add = 1"],
  ["Kotlin trailing comment after char literal", "A.kt", "val separator = ',' // CSV"],
  ["Rust trailing comment after lifetime", "a.rs", "fn first<'a>(s: &'a str) -> &'a str { s } // borrow"],
  ["Python trailing comment", "a.py", 'name = "a#b"  # user name'],
  ["shell trailing comment", "a.sh", 'echo "$#" # print count'],
  ["SQL trailing comment", "q.sql", "SELECT id FROM users -- active only"],
  ["bare TODO", "A.swift", "// TODO:"],
  ["comment added on a changed line", "A.swift", "let retries = 3 // retry"],
];

const allowed: ReadonlyArray<readonly [string, string, string]> = [
  ["URL in a string", "A.swift", 'let host = "https://example.com/path"'],
  ["comment markers in a Swift multi-line string", "A.swift", 'let text = """\n// not a comment\n/* nor this */\n"""'],
  ["comment markers in a raw Swift string", "A.swift", 'let pattern = #"// \\d+ "#'],
  ["comment markers in a JS template literal", "a.ts", "const help = `\n// usage: run\n`"],
  ["regex with escaped slashes", "a.ts", "const scheme = /^https?:\\/\\//"],
  ["CSS url without quotes", "a.css", ".hero { background: url(http://example.com/a.png); }"],
  ["Swift compiler directives", "A.swift", "#if DEBUG\nlet verbose = true\n#endif"],
  ["MARK and swiftlint directives", "A.swift", "// MARK: - Layout\nlet view = cell as! Cell // swiftlint:disable:this force_cast"],
  ["Swift package tools version", "Package.swift", "// swift-tools-version: 6.2\nimport PackageDescription"],
  ["oxlint directive", "a.ts", "// oxlint-disable-next-line no-console\nconsole.log(1)"],
  ["TODO with a reason", "A.swift", "// TODO: remove once API v2 ships"],
  ["TypeScript directives", "a.ts", "// @ts-expect-error legacy types\nconst a = load() // eslint-disable-line no-undef\n/// <reference types=\"node\" />"],
  ["bundler annotations", "a.ts", "const lazy = import(/* webpackChunkName: \"chart\" */ \"./chart\")\nconst x = /* @__PURE__ */ make()"],
  ["license block", "a.ts", "/*\n * Copyright 2026 Example\n */\nexport {}"],
  ["Python shebang and directives", "a.py", "#!/usr/bin/env python3\n# -*- coding: utf-8 -*-\nimport os  # noqa: F401\nx = y  # type: ignore[attr-defined]"],
  ["hash inside a Python string", "a.py", 'color = "#ff0000"'],
  ["shell parameter expansions", "a.sh", 'count=${#items[@]}\necho "$#" "a#b"'],
  ["shell heredoc body", "a.sh", "cat > README.md <<'EOF'\n# Title\nEOF"],
  ["unsupported file type", "README.md", "# Title\n// not code"],
];

for (const [name, filePath, text] of rejected) {
  test(`rejects ${name}`, () => {
    assert.notDeepEqual(bannedLines(filePath, text), []);
  });
}

for (const [name, filePath, text] of allowed) {
  test(`allows ${name}`, () => {
    assert.deepEqual(bannedLines(filePath, text), []);
  });
}

test("allows a comment that the edit keeps", () => {
  assert.deepEqual(bannedLines("a.ts", "const a = 2 // legacy note", "const a = 1 // legacy note"), []);
});

test("allows a kept block comment when surrounding code changes", () => {
  assert.deepEqual(bannedLines("a.ts", "/** Legacy. */\nexport const a = 2", "/** Legacy. */\nexport const a = 1"), []);
});

test("rejects a second copy of a kept comment", () => {
  assert.deepEqual(bannedLines("a.ts", "a() // note\nb() // note", "a() // note"), ["b() // note"]);
});
