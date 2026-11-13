import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { highlightCode, parseLineRanges, TOKEN_CLASSES } from "../core/highlight.mts";

const span = (tokenClass: string, text: string) => `<span class="tk-${tokenClass}">${text}</span>`;
const line = (html: string, extraClass = "") => `<span class="ln${extraClass}">${html}</span>`;

test("swift keywords, types, numbers, strings, comments and function calls get their own classes", () => {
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
  assert.ok(html.includes(span("attr", "@MainActor")));
  assert.ok(html.includes(line(span("str", "line"))));
  assert.equal((html.match(/class="ln"/g) ?? []).length, 4);
});

test("shell colours keywords, variables, strings and comments, and keeps flags plain", () => {
  const html = highlightCode('if [ -f "$FILE" ]; then\n  echo "$HOME" $HOME # note\nfi', "bash");
  assert.ok(html.includes(span("kw", "if")));
  assert.ok(html.includes(span("kw", "then")));
  assert.ok(html.includes(span("str", '"$FILE"')));
  assert.ok(html.includes(`${span("var", "$HOME")} ${span("com", "# note")}`));
  assert.ok(!html.includes(span("var", "-f")));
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

test("json keys have their own class, string values are strings, literals are keywords", () => {
  const html = highlightCode('{"name": "x", "n": -1.5, "ok": true, "none": null}', "json");
  assert.ok(html.includes(span("key", '"name"')));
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

test("plain text languages stay plain and HTML is escaped everywhere", () => {
  for (const language of ["", "text", "txt", "plain", "plaintext", "output", "console", "log"]) {
    assert.equal(highlightCode('if <b a="1">&</b> 42', language), line("if &lt;b a=\"1\"&gt;&amp;&lt;/b&gt; 42"), language);
  }
  assert.equal(highlightCode('let s = "<i>"', "swift"), line(`${span("kw", "let")} s = ${span("str", '"&lt;i&gt;"')}`));
});

test("objc colours directives, preprocessor lines, @-strings, message sends, keywords and types", () => {
  const html = highlightCode('#import "Call.h"\n@interface Call : NSObject\n- (BOOL)openURL:(NSURL *)url {\n  NSString *s = [NSString stringWithFormat:@"%@", url.host]; // route\n  if (!s) { return NO; }\n}', "objc");
  assert.ok(html.includes(`${span("attr", "#import")} ${span("str", '"Call.h"')}`));
  assert.ok(html.includes(`${span("attr", "@interface")} ${span("ty", "Call")} : ${span("ty", "NSObject")}`));
  assert.ok(html.includes(`(${span("kw", "BOOL")})openURL:(${span("ty", "NSURL")} *)url`));
  assert.ok(html.includes(span("str", '@"%@"')));
  assert.ok(html.includes(span("com", "// route")));
  assert.ok(html.includes(`${span("kw", "return")} ${span("kw", "NO")}`));
  for (const language of ["objective-c", "objectivec", "obj-c", "m", "mm", "ObjC"]) {
    assert.equal(highlightCode("return YES;", language), highlightCode("return YES;", "objc"), language);
  }
});

test("a language without its own grammar gets strings, numbers, comments, keywords and calls coloured", () => {
  const python = highlightCode('def run(x): # go\n  return "a" if x > 0x1F else None', "python");
  assert.ok(python.includes(`${span("kw", "def")} ${span("fn", "run")}(x): ${span("com", "# go")}`));
  assert.ok(python.includes(`${span("kw", "return")} ${span("str", '"a"')} ${span("kw", "if")} x &gt; ${span("num", "0x1F")}`));
  assert.ok(python.includes(span("kw", "None")));
  const kotlin = highlightCode("val n = 3 // c\n/* block */ fun f() = 'x'", "kotlin");
  assert.ok(kotlin.includes(`${span("kw", "val")} n = ${span("num", "3")} ${span("com", "// c")}`));
  assert.ok(kotlin.includes(span("com", "/* block */")));
  assert.ok(kotlin.includes(span("str", "'x'")));
  assert.ok(highlightCode("<!-- note -->", "html").includes(span("com", "&lt;!-- note --&gt;")));
  assert.ok(!highlightCode("a#b", "yaml").includes("tk-com"));
});

test("the generic colouring tells a preprocessor line from a # comment, and an apostrophe from a quote", () => {
  const c = highlightCode("#include <stdio.h>\n  #define N 3\n# import os", "c");
  assert.ok(c.includes(span("attr", "#include")));
  assert.ok(c.includes(`  ${span("attr", "#define")} N`));
  assert.ok(c.includes(span("com", "# import os")));
  const prose = highlightCode("msg: it's fine, isn't it 'quoted'", "yaml");
  assert.ok(prose.includes("it's fine, isn't it "));
  assert.ok(prose.includes(span("str", "'quoted'")));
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

test("a word directly followed by a parenthesis is a function call, unless it is a keyword or a type", () => {
  const swift = highlightCode("print(value)\nif (ok) {}\nText(title)", "swift");
  assert.ok(swift.includes(span("fn", "print")));
  assert.ok(swift.includes(`${span("kw", "if")} (ok)`));
  assert.ok(swift.includes(span("ty", "Text")));
  assert.ok(highlightCode("render(page)", "ts").includes(span("fn", "render")));
  assert.ok(!highlightCode("print (value)", "swift").includes("tk-fn"));
});

test("swift macros share the attribute class", () => {
  assert.ok(highlightCode("#Preview { }", "swift").includes(span("attr", "#Preview")));
});

test("shell variables use the variable class and function calls the function class", () => {
  const html = highlightCode("greet() { echo ${NAME} $1; }", "sh");
  assert.ok(html.includes(span("fn", "greet")));
  assert.ok(html.includes(span("var", "${NAME}")));
  assert.ok(html.includes(span("var", "$1")));
});

test("json keys and literals stay apart from string values", () => {
  const html = highlightCode('{"on": false}', "json");
  assert.ok(html.includes(span("key", '"on"')));
  assert.ok(html.includes(span("kw", "false")));
});

test("code.css holds a light and a dark value for every token class and colours it", async () => {
  const css = await readFile(new URL("../skills/visualize/template/components/code.css", import.meta.url), "utf8");
  const declarations = (selector: string) => {
    const start = css.indexOf(selector);
    assert.notEqual(start, -1, `${selector} is missing`);
    return css.slice(start, css.indexOf("}", start));
  };
  const light = declarations(":root {");
  const dark = declarations(':root[data-theme="dark"] {');
  const systemDark = declarations(':root:not([data-theme="light"]) {');
  for (const tokenClass of TOKEN_CLASSES) {
    const variable = new RegExp(`--code-${tokenClass}: [^;]+;`);
    for (const block of [light, dark, systemDark]) {
      assert.match(block, variable, `--code-${tokenClass} is missing in a theme`);
    }
    assert.ok(css.includes(`.tk-${tokenClass} { color: var(--code-${tokenClass});`), `.tk-${tokenClass} is not coloured`);
  }
  assert.match(light, /--code-plain: [^;]+;/);
  assert.match(dark, /--code-plain: [^;]+;/);
  assert.notEqual(light.match(/--code-kw: [^;]+;/)?.[0], dark.match(/--code-kw: [^;]+;/)?.[0]);
});
