import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { DocumentError, type Block, parseDocument, readDocumentHeader } from "../core/document.mts";
import { parsePlanBands, splitSections } from "../core/plan-sections.mts";
import { parsePlan } from "../core/visualize.mts";

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "documents");

const HEADER = "---\nkind: note\nid: n-1\ntitle: A note\n---\n";

function parse(body: string) {
  const document = parseDocument(HEADER + body);
  assert.ok(document);
  return document;
}

function blocksOf(body: string): Block[] {
  return parse(body).bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks));
}

function lineOfFailure(body: string, pattern: RegExp): number {
  try {
    parseDocument(HEADER + body);
  } catch (error) {
    assert.ok(error instanceof DocumentError, String(error));
    assert.match(error.message, pattern);
    return error.line;
  }
  assert.fail("expected the document to fail");
}

test("a file without kind: is not a document and still parses as a plan", () => {
  const plan = "# Add automerge\nOutcome: it merges\nType: Plan\n\n## Steps\n- S1 Do it\n  files: none\n  done-when: yes\n  check: manual\n";
  assert.equal(parseDocument(plan), null);
  assert.equal(parseDocument("---\ntitle: No kind here\n---\n\n## Steps\n"), null);
  assert.equal(parsePlan(plan).steps.length, 1);
  assert.equal(readDocumentHeader(plan), null);
});

test("the lesson fixture yields typed sections, cells and blocks", async () => {
  const lesson = parseDocument(await readFile(join(FIXTURES, "lesson-0001.md"), "utf8"));
  assert.ok(lesson);
  assert.deepEqual(
    { kind: lesson.kind, id: lesson.id, title: lesson.title, course: lesson.course, number: lesson.number, minutes: lesson.minutes },
    { kind: "lesson", id: "app-intents-0001", title: "Intents and App Shortcuts", course: "App Intents", number: 1, minutes: 12 },
  );
  assert.deepEqual(lesson.meta.ideas, ["An intent is a struct the compiler describes for the system", "An App Shortcut gives the intent a phrase, on install"]);
  assert.equal(lesson.warnings.length, 0);
  assert.deepEqual(lesson.bands.map((band) => band.title), [
    "An intent is a struct the compiler describes",
    "An App Shortcut gives it a phrase",
    "Try it",
    "Check yourself",
    "Next",
  ]);
  const types = new Set(lesson.bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks.map((block) => block.type))));
  for (const type of ["prose", "terms", "code", "callout", "mermaid", "compare", "steps", "predict", "quiz", "next"]) {
    assert.ok(types.has(type as Block["type"]), type);
  }
  const intent = lesson.bands[0]?.cells ?? [];
  assert.deepEqual(intent.map((cell) => [cell.title, cell.beside]), [["What it is", false], ["In 99", true], ["Where the description comes from", false]]);
  assert.equal(lesson.bands[2]?.label, "5 minutes");
  assert.equal(lesson.bands[3]?.cells[0]?.wide, true);
  assert.equal(lesson.sources.length, 7);
});

test("prose renders paragraphs, lists, emphasis, code, marker, links and cites", () => {
  const [prose] = blocksOf("## S\n\nA **bold** and *soft* with `code <b>` and ==marked==.\nSecond line.\n\n- one\n- two [x](https://example.com) and [Doc](https://example.com/d){cite}\n\n1. first\n2. second\n");
  assert.equal(prose?.type, "prose");
  assert.equal(
    (prose as { html: string }).html,
    '<p>A <strong>bold</strong> and <em>soft</em> with <code>code &lt;b&gt;</code> and <mark>marked</mark>. Second line.</p>' +
      '<ul><li>one</li><li>two <a href="https://example.com" target="_blank" rel="noopener">x</a> and <a class="cite" href="https://example.com/d" target="_blank" rel="noopener">[Doc]</a></li></ul>' +
      "<ol><li>first</li><li>second</li></ol>",
  );
});

test("prose escapes HTML and refuses unsafe link schemes", () => {
  const [prose] = blocksOf("## S\n\n<script>alert(1)</script> & done\n");
  assert.equal((prose as { html: string }).html, "<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; done</p>");
  assert.equal(lineOfFailure("## S\n\n[x](javascript:alert(1))\n", /not http, https or mailto/), 8);
});

test("images and links to other documents go through the resolvers", () => {
  const document = parseDocument(`${HEADER}## S\n\n![shot](a/b.png) and [Other](../other.md#top)\n`, {
    image: (source) => ({ thumb: `data:resolved,${source}`, original: `page.assets/${source}`, type: "gif" }),
    documentLink: (href) => `built/${href}`,
  });
  const html = (document?.bands[0]?.cells[0]?.blocks[0] as { html: string }).html;
  assert.ok(html.includes('<button type="button" class="zoom inline" data-asset data-type="gif" data-original="page.assets/a/b.png" data-caption="shot"'));
  assert.ok(html.includes('<img src="data:resolved,a/b.png" alt="shot">'));
  assert.ok(html.includes('<a href="built/../other.md#top">Other</a>'));
});

test("a video with no poster becomes a plain play tile, and diff-images refuses videos", () => {
  const resolvers = { image: (source: string) => ({ thumb: null, original: source, type: "video" as const }), documentLink: (href: string) => href };
  const html = (parseDocument(`${HEADER}## S\n\n![clip](a.mp4)\n`, resolvers)?.bands[0]?.cells[0]?.blocks[0] as { html: string }).html;
  assert.ok(html.includes('class="zoom inline plain"') && !html.includes("<img"));
  assert.throws(() => parseDocument(`${HEADER}## S\n\n\`\`\`diff-images\n![a](a.png)\n![b](b.mp4)\n\`\`\`\n`, { ...resolvers, image: (source) => ({ thumb: null, original: source, type: source.endsWith(".mp4") ? "video" : "image" }) }), /not videos/);
});

test("a resolver failure carries the line of the text that used it", () => {
  const resolvers = { image: (source: string) => { throw new Error(`Image not found: ${source}`); }, documentLink: (href: string) => href };
  assert.throws(
    () => parseDocument(`${HEADER}## S\n\nfine\n\n![x](missing.png)\n`, resolvers),
    (error: unknown) => error instanceof DocumentError && error.line === 10 && /Image not found: missing.png/.test(error.message),
  );
});

test("code blocks take title and mark from the fence line", () => {
  const [code] = blocksOf('## S\n\n```swift title="A b.swift" mark=2-3\nlet a = 1\nlet b = 2\nlet c = 3\n```\n');
  assert.equal(code?.type, "code");
  const block = code as Extract<Block, { type: "code" }>;
  assert.deepEqual([block.language, block.title, block.shell, block.raw], ["swift", "A b.swift", false, "let a = 1\nlet b = 2\nlet c = 3"]);
  assert.equal((block.html.match(/ln mark/g) ?? []).length, 2);
  assert.equal(blocksOf("## S\n\n```bash\necho hi\n```\n").map((block) => (block as { shell: boolean }).shell)[0], true);
});

test("code block options that cannot work fail with the fence line", () => {
  assert.equal(lineOfFailure("## S\n\n```swift mark: 3-5\nx\n```\n", /not a code block option/), 8);
  assert.equal(lineOfFailure("## S\n\n```swift mark=9\nx\n```\n", /beyond the 1 lines/), 8);
  assert.equal(lineOfFailure("## S\n\n```swift size=2\nx\n```\n", /unknown code block option "size"/), 8);
});

test("an unclosed block fails at its opening line", () => {
  assert.equal(lineOfFailure("## S\n\n```swift\nlet a = 1\n", /never closed/), 8);
});

test("a malformed block fails with its source line", () => {
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: Q?\na: one\nb: two\nanswer: a\n```\n", /quiz question 1 has no feedback/), 9);
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: Q?\na: one\nb: two\nfeedback: f\n```\n", /quiz question 1 has no answer/), 9);
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: Q?\na: one\nb: two\nanswer: z\nfeedback: f\n```\n", /answer "z", which is not one of its options/), 12);
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: Q?\na: one\nanswer: a\nfeedback: f\n```\n", /needs at least two options/), 9);
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: Q?\nbogus line\n```\n", /expected "key: value"/), 10);
  assert.equal(lineOfFailure("## S\n\n```mermaid\nflowchart LR\n  A --> B\n  B [[[\n```\n", /mermaid: Parse error/), 11);
  assert.equal(lineOfFailure("## S\n\n```compare\n| a | b |\n| 1 |\n```\n", /row has 1 cells but the header has 2/), 10);
  assert.equal(lineOfFailure("## S\n\n```callout shout\nx\n```\n", /callout must be note, important, warn or win/), 8);
  assert.equal(lineOfFailure("## S\n\n```diff-images\n![a](a.png)\n```\n", /exactly two images, found 1/), 8);
  assert.equal(lineOfFailure("## S\n\n```evidence\nclaim: c\nstatus: maybe\n```\n", /status must be done, fail, ask, todo, blocked/), 10);
});

const QUIZ = "```quiz\nquestion: Q?\na: x\nb: y\nanswer: a\nfeedback: f\n```\n\n";

type QuizBlock = Extract<Block, { type: "quiz" }>;

test("a quiz warns when option word counts differ", () => {
  const document = parse("## S\n\n```quiz\nquestion: Q?\na: one word\nb: two\nanswer: a\nfeedback: f\n```\n");
  assert.equal(document.warnings.length, 1);
  assert.match(document.warnings[0] ?? "", /^line 9: quiz question 1 options have different word counts \(2, 1\)/);
});

test("a document holds several quiz blocks; each knows where its questions start on the page and the last one carries the score", () => {
  const second = "```quiz\ntitle: Check\nquestion: Q?\na: x\nb: y\nanswer: a\nfeedback: f\n---\nquestion: R?\na: x\nb: y\nanswer: b\nfeedback: f\n```\n\n";
  const quizzes = blocksOf(`## S\n\n${QUIZ}${second}## T\n\n${QUIZ}`).filter((block): block is QuizBlock => block.type === "quiz");
  assert.deepEqual(quizzes.map((block) => [block.title, block.offset, block.questions.length, block.last]), [
    [null, 0, 1, false],
    ["Check", 1, 2, false],
    [null, 3, 1, true],
  ]);
});

test("a quiz title belongs to the first question only", () => {
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: Q?\na: x\nb: y\nanswer: a\nfeedback: f\n---\ntitle: Late\nquestion: R?\na: x\nb: y\nanswer: a\nfeedback: f\n```\n", /quiz question 2 has an unknown key "title"/), 15);
});

test("quiz text keeps the one-line form and takes a | value with prose, inline code and fenced code", () => {
  const [quiz] = blocksOf([
    "## S", "",
    "````quiz",
    "question: |",
    "  What does this print?",
    "",
    "  ```sh title=\"ignored.sh\"",
    "  echo \"$HOME\"",
    "",
    "  echo ==ok==",
    "  ```",
    "a: Plain **one line** with `code`",
    "b: |",
    "  Run `ls` first, then:",
    "  ```sh",
    "  ls -la",
    "  ```",
    "c: Another plain line",
    "answer: b",
    "feedback: |",
    "  Because `ls` lists files.",
    "  ```sh",
    "  ls",
    "  ```",
    "````", "",
  ].join("\n")) as [QuizBlock];
  const [question] = quiz.questions;
  assert.ok(question);
  assert.ok(question.prompt.startsWith('<div class="qblock"><div class="prose"><p>What does this print?</p></div><div class="code"><pre class="shell"><code>'));
  assert.ok(question.prompt.includes('<span class="ln">echo ==ok==</span>'));
  assert.ok(question.prompt.includes('<span class="ln"></span><span class="ln">echo ==ok==</span>'));
  assert.equal(question.options[0]?.html, "Plain <strong>one line</strong> with <code>code</code>");
  assert.equal(question.options[1]?.html, '<div class="qblock"><div class="prose"><p>Run <code>ls</code> first, then:</p></div><div class="code"><pre class="shell"><code><span class="ln">ls -la</span></code></pre></div></div>');
  assert.equal(question.options[2]?.html, "Another plain line");
  assert.ok(question.feedback.includes('<div class="code"><pre class="shell"><code><span class="ln">ls</span>'));
});

test("quiz text with a | value counts its words without the fence lines, and fails clearly when empty or not text and code", () => {
  const document = parse("## S\n\n````quiz\nquestion: Q?\na: |\n  one two\n  ```sh\n  ls -la\n  ```\nb: three four five six\nanswer: a\nfeedback: f\n````\n");
  assert.equal(document.warnings.length, 0);
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: |\na: x\nb: y\nanswer: a\nfeedback: f\n```\n", /quiz question 1 question is empty/), 9);
  assert.equal(lineOfFailure("## S\n\n````quiz\nquestion: |\n  ```mermaid\n  flowchart LR\n    A --> B\n  ```\na: x\nb: y\nanswer: a\nfeedback: f\n````\n", /quiz question 1 question can hold text and code blocks, not a mermaid block/), 9);
  assert.equal(lineOfFailure("## S\n\n```quiz\nquestion: \na: x\nb: y\nanswer: a\nfeedback: f\n```\n", /quiz question 1 has no question/), 9);
});

test("steps hold prose and code, and mark the predict step", () => {
  const [steps] = blocksOf("## S\n\n````steps\n- predict: Guess **first**.\n- Run it:\n\n  ```sh\n  echo hi\n  ```\n- Done.\n````\n");
  const block = steps as Extract<Block, { type: "steps" }>;
  assert.deepEqual(block.steps.map((step) => [step.predict, step.blocks.map((inner) => inner.type)]), [
    [true, ["prose"]],
    [false, ["prose", "code"]],
    [false, ["prose"]],
  ]);
});

test("terms and compare read pipe tables, compare cells carry yes and no", () => {
  const [terms, compare] = blocksOf("## S\n\n```terms\n| Member | Job |\n|---|---|\n| `a` | does a \\| b |\n```\n\n```compare\n| | X | Y |\n| row | no: nope | yes: yup |\n```\n");
  assert.deepEqual((terms as Extract<Block, { type: "terms" }>).rows, [["<code>a</code>", "does a | b"]]);
  assert.deepEqual((compare as Extract<Block, { type: "compare" }>).rows[0]?.map((cell) => cell.tone), [null, "no", "yes"]);
});

test("gallery and diff-images read image lines, diff-images takes exactly two", () => {
  const [gallery, diff] = blocksOf("## S\n\n```gallery\n![One](a.png)\n![Two](b.png)\n```\n\n```diff-images\n![rc](a.png)\n![tip](b.png)\n```\n");
  assert.deepEqual((gallery as Extract<Block, { type: "gallery" }>).images.map((image) => image.caption), ["One", "Two"]);
  assert.deepEqual((diff as Extract<Block, { type: "diff-images" }>).images.map((image) => image.caption), ["rc", "tip"]);
});

test("options, evidence, next and predict read key: value records", () => {
  const blocks = blocksOf([
    "## S", "",
    "```options", "option: Vendor Pele", "status: chosen", "reason: Pinned and offline.", "---", "option: Use a CDN", "status: rejected", "reason: Needs the network.", "```", "",
    "```evidence", "claim: The grid wraps", "status: done", "output: line one", "  line two", "---", "claim: Slider works", "status: fail", "proof: Stuck at `0`", "```", "",
    "```next", "Read next: [Docs](https://example.com)", "Then: sleep", "```", "",
    "```predict", "question: Will it fail?", "answer: Yes.", "```", "",
  ].join("\n"));
  const [options, evidence, next, predict] = blocks as [
    Extract<Block, { type: "options" }>, Extract<Block, { type: "evidence" }>, Extract<Block, { type: "next" }>, Extract<Block, { type: "predict" }>,
  ];
  assert.deepEqual(options.options.map((option) => option.status), ["chosen", "rejected"]);
  assert.deepEqual(evidence.rows.map((row) => [row.status, row.output, row.proof]), [["done", "line one\nline two", null], ["fail", null, "Stuck at <code>0</code>"]]);
  assert.deepEqual(next.rows.map((row) => row.label), ["Read next", "Then"]);
  assert.equal(predict.answer, "Yes.");
});

test("the sources block lists every cite once, wherever it appears", () => {
  const [sources] = blocksOf("## S\n\n```sources\n```\n\nA[Doc](https://e.com/a){cite} B[Doc](https://e.com/a){cite} C[Other](https://e.com/b){cite}\n");
  assert.deepEqual((sources as Extract<Block, { type: "sources" }>).sources, [
    { label: "Doc", url: "https://e.com/a" },
    { label: "Other", url: "https://e.com/b" },
  ]);
});

test("frontmatter is validated and cells need a section", () => {
  assert.throws(() => parseDocument("---\nkind: poem\nid: x\ntitle: T\n---\n"), /kind must be one of/);
  assert.throws(() => parseDocument("---\nkind: note\ntitle: T\n---\n"), /needs id/);
  assert.throws(() => parseDocument("---\nkind: lesson\nid: x\ntitle: T\nminutes: soon\n---\n"), /minutes must be a number/);
  assert.throws(() => parseDocument("---\nkind: decision\nid: x\ntitle: T\nstatus: maybe\n---\n"), /status must be one of proposed/);
  assert.equal(lineOfFailure("### Cell\n", /must sit inside a ## section/), 6);
  assert.equal(lineOfFailure("## S\n\n#### Deep\n", /only #, ## and ### headings/), 8);
});

test("code may come before the first section, other blocks may not", () => {
  const document = parse("Run this first:\n\n```sh\nls\n```\n\nThen read on.\n\n## First\n");
  assert.deepEqual(document.intro.map((block) => block.type), ["prose", "code", "prose"]);
  assert.throws(() => parse("```quiz\nquestion: q\n```\n\n## First\n"), /only prose and code may come before the first one/);
});

test("text before the first section is the lede, and band ids stay unique", () => {
  const document = parse("Why this note exists, in a **sentence**.\n\n## Same\n\n## Same\n");
  assert.equal(document.lede, "<p>Why this note exists, in a <strong>sentence</strong>.</p>");
  assert.deepEqual(document.bands.map((band) => band.id), ["same", "same-2"]);
});

test("a pipe table in a section renders with the table component, inline markdown and escaped pipes included", () => {
  const [before, table, after] = blocksOf("## S\n\nFlags:\n| Flag | **Meaning** |\n|:---|---:|\n| `-e` | stops |\n| a \\| b | [x](https://example.com) |\n\nDone.\n").flatMap((block) =>
    block.type === "prose" ? block.html.split(/(?=<div class="table-scroll">)|(?<=<\/table><\/div>)/) : [],
  );
  assert.equal(before, "<p>Flags:</p>");
  assert.equal(
    table,
    '<div class="table-scroll"><table class="table"><thead><tr><th>Flag</th><th><strong>Meaning</strong></th></tr></thead>' +
      '<tbody><tr><td><code>-e</code></td><td>stops</td></tr><tr><td>a | b</td><td><a href="https://example.com" target="_blank" rel="noopener">x</a></td></tr></tbody></table></div>',
  );
  assert.equal(after, "<p>Done.</p>");
});

test("a pipe table without outer pipes renders too, and a lone pipe or rule stays prose", () => {
  const html = blocksOf("## S\n\nA | B\n--|--\n1 | 2\n").map((block) => (block as { html: string }).html).join("");
  assert.ok(html.startsWith('<div class="table-scroll"><table class="table"><thead><tr><th>A</th><th>B</th>'), html);
  const prose = blocksOf("## S\n\nUse a | b here\n---\n").map((block) => (block as { html: string }).html).join("");
  assert.equal(prose, "<p>Use a | b here ---</p>");
});

test("a pipe table row with the wrong number of cells fails with its line", () => {
  assert.equal(lineOfFailure("## S\n\n| A | B |\n|---|---|\n| 1 | 2 | 3 |\n", /this table row has 3 cells but the header has 2/), 10);
});

test("a link to a heading on the same page points at that section's id", () => {
  const document = parse("## Some Heading | a label\n\n[x](#Some%20Heading) and [y](#some-heading)\n");
  const html = (document.bands[0]?.cells[0]?.blocks[0] as { html: string }).html;
  assert.equal(document.bands[0]?.id, "some-heading");
  assert.equal(html, '<p><a href="#some-heading">x</a> and <a href="#some-heading">y</a></p>');
});

test("a heading that leaves a code name plain is warned about when the document writes it as code elsewhere", () => {
  const plain = parse("## Layers\n\n### CAMetalLayer: Metal draws\n\n`CAMetalLayer` and `draw(_:)` meet in `nextDrawable()`.\n\n### Why nextDrawable waits\n\nIt blocks.\n");
  assert.deepEqual(plain.warnings, [
    "line 8: heading writes CAMetalLayer as plain text, which shows in capitals; write `CAMetalLayer`",
    "line 12: heading writes nextDrawable as plain text, which shows in capitals; write `nextDrawable`",
  ]);
});

test("a heading is not warned about for names in backticks, ordinary words or names only seen in code blocks", () => {
  const clean = "## Layers and draw\n\n### `CAMetalLayer` and GitHub\n\n`CAMetalLayer` calls `draw`, then a `layers` list.\n\n```js\nconst site = `GitHub`;\n```\n";
  assert.deepEqual(parse(clean).warnings, []);
});

test("a heading is not warned about for names in link targets, term meanings or nested code blocks", () => {
  const hidden = "## A [layer]{what CAMetalLayer draws}\n\n### [`AudioContext`](https://example.com/AudioContext)\n\n`CAMetalLayer` and `AudioContext`.\n\n## Moving to GitHub\n\n````details\nsummary: More\n\n```js\nconst site = `GitHub`;\n```\n````\n";
  assert.deepEqual(parse(hidden).warnings, []);
});

test("code names wrapped across lines or joined with underscores are recognised in headings", () => {
  const wrapped = "## Raise max_connections for CAMetalLayer\n\nA span `that\nwraps` before `CAMetalLayer` and `max_connections`.\n";
  assert.deepEqual(parse(wrapped).warnings.map((warning) => /writes (\w+)/.exec(warning)?.[1]), ["max_connections", "CAMetalLayer"]);
});

test("a plan section heading is reported with its own line", () => {
  const lines = (text: string) => text.split("\n").map((line, index) => ({ text: line, number: index + 1 }));
  const resolvers = { image: () => { throw new Error("no image"); }, documentLink: (url: string) => url };
  const bandsOf = (text: string) => parsePlanBands(splitSections(lines(text)), resolvers, "");
  assert.match(bandsOf("# Plan\n\n## Why CAMetalLayer matters\n\n`CAMetalLayer`\n").warnings[0] ?? "", /^line 3: /);
});
