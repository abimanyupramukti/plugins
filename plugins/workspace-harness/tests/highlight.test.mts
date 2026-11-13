import assert from "node:assert/strict";
import { test } from "node:test";
import { highlightCode, parseLineRanges } from "../core/highlight.mts";

const span = (tokenClass: string, text: string) => `<span class="tk-${tokenClass}">${text}</span>`;
const line = (html: string, extraClass = "") => `<span class="ln${extraClass}">${html}</span>`;

test("swift keywords are blue, types and numbers bold, strings and comments their own classes", () => {
  const html = highlightCode('struct Open: AppIntent {\n  static let title = "Hi \\(x)" // greet\n  let count = 3\n}', "swift");
  assert.equal(html, [
    line(`${span("kw", "struct")} ${span("ty", "Open")}: ${span("ty", "AppIntent")} {`),
    line(`  ${span("kw", "static")} ${span("kw", "let")} title = ${span("str", '"Hi \\(x)"')} ${span("com", "// greet")}`),
    line(`  ${span("kw", "let")} count = ${span("num", "3")}`),
    line("}"),
  ].join(""));
});

test("swift attributes and multi-line strings stay one token across lines", () => {
  const html = highlightCode('@MainActor\nlet text = """\nline\n"""', "swift");
  assert.ok(html.includes(span("kw", "@MainActor")));
  assert.ok(html.includes(line(span("str", "line"))));
  assert.equal((html.match(/class="ln"/g) ?? []).length, 4);
});

test("shell colours keywords, variables, strings and comments, and keeps flags plain", () => {
  const html = highlightCode('if [ -f "$FILE" ]; then\n  echo "$HOME" $HOME # note\nfi', "bash");
  assert.ok(html.includes(span("kw", "if")));
  assert.ok(html.includes(span("kw", "then")));
  assert.ok(html.includes(span("str", '"$FILE"')));
  assert.ok(html.includes(`${span("ty", "$HOME")} ${span("com", "# note")}`));
  assert.ok(!html.includes(span("ty", "-f")));
  for (const language of ["sh", "zsh", "shell"]) {
    assert.equal(highlightCode("echo $X", language), highlightCode("echo $X", "bash"));
  }
});

test("a # inside a shell word is not a comment", () => {
  assert.ok(!highlightCode("echo a#b", "sh").includes("tk-com"));
});

test("digits inside a shell word or path are not numbers", () => {
  const html = highlightCode("swiftc -target arm64-apple-ios16.0-simulator 0001-open.swift", "sh");
  assert.ok(!html.includes("tk-num"));
  assert.ok(highlightCode("sleep 2", "sh").includes(span("num", "2")));
});

test("json keys are bold, string values are strings, literals are keywords", () => {
  const html = highlightCode('{"name": "x", "n": -1.5, "ok": true, "none": null}', "json");
  assert.ok(html.includes(span("ty", '"name"')));
  assert.ok(html.includes(span("str", '"x"')));
  assert.ok(html.includes(span("num", "-1.5")));
  assert.ok(html.includes(span("kw", "true")));
  assert.ok(html.includes(span("kw", "null")));
});

test("ts and js share one grammar with template strings and comments", () => {
  const source = "const total: number = 1; // sum\nconst s = `a ${b}`;\nclass Box {}";
  const html = highlightCode(source, "ts");
  assert.ok(html.includes(span("kw", "const")));
  assert.ok(html.includes(span("com", "// sum")));
  assert.ok(html.includes(span("str", "`a ${b}`")));
  assert.ok(html.includes(span("ty", "Box")));
  assert.equal(highlightCode(source, "js"), html);
  assert.equal(highlightCode(source, "typescript"), html);
});

test("diff colours only added and removed lines", () => {
  const html = highlightCode("--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@\n context\n-old\n+new", "diff");
  assert.equal(html, [
    line("--- a/x", " meta"),
    line("+++ b/x", " meta"),
    line("@@ -1,2 +1,2 @@", " hunk"),
    line(" context"),
    line("-old", " del"),
    line("+new", " add"),
  ].join(""));
});

test("unknown languages stay plain and HTML is escaped everywhere", () => {
  assert.equal(highlightCode('<b a="1">&</b>', "yaml"), line("&lt;b a=\"1\"&gt;&amp;&lt;/b&gt;"));
  assert.equal(highlightCode('let s = "<i>"', "swift"), line(`${span("kw", "let")} s = ${span("str", '"&lt;i&gt;"')}`));
});

test("mark ranges wrap exactly the marked lines", () => {
  const html = highlightCode("a\nb\nc\nd\ne", "text", parseLineRanges("2-3, 5"));
  assert.equal(html, [line("a"), line("b", " marked"), line("c", " marked"), line("d"), line("e", " marked")].join(""));
});

test("line ranges reject text and reversed ranges", () => {
  assert.deepEqual([...parseLineRanges("3-5")], [3, 4, 5]);
  assert.deepEqual([...parseLineRanges("1, 4")], [1, 4]);
  assert.throws(() => parseLineRanges("a-b"), /not a line or a range/);
  assert.throws(() => parseLineRanges("5-3"), /ends before it starts/);
});
