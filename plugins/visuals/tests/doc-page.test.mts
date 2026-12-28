import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { briefFromBands } from "../core/page-brief.mts";
import { fileURLToPath } from "node:url";
import { assembleDocumentTemplate } from "../core/assemble.mts";
import { writeAllDocuments, writeDocumentPage } from "../core/document-page.mts";
import { BLOCK_TYPES } from "../core/document.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "documents");
const VAULT_LESSONS = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "vault-lessons");
const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "template");

interface View {
  title: string;
  mark: string;
  crumb: string;
  hero: string;
  bands: string;
  help: string;
  toc: string;
}

const { renderDocument, BLOCK_RENDERERS, tipShift } = await loadTemplateScripts<{
  renderDocument: (data: unknown) => View;
  BLOCK_RENDERERS: Record<string, unknown>;
  tipShift: (left: number, right: number, viewportWidth: number) => number;
}>(["core.js", "quiz.js", "gallery.js", "explain.js", "sim-kit.js", "sim.js", "blocks.js", "doc.js"], ["renderDocument", "BLOCK_RENDERERS", "tipShift"]);

async function workspace(): Promise<string> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "doc-page-")));
  await mkdir(join(root, ".context"), { recursive: true });
  await cp(FIXTURES, join(root, "course"), { recursive: true });
  return root;
}

async function buildView(root: string, name: string): Promise<{ view: View; html: string; data: Record<string, unknown>; path: string }> {
  const { path } = await writeDocumentPage(join(root, "course", name));
  const html = await readFile(path, "utf8");
  const json = /<script type="application\/json" id="doc-data">([\s\S]*?)<\/script>/.exec(html)?.[1];
  assert.ok(json, "the page embeds its data");
  const data = JSON.parse(json) as Record<string, unknown>;
  return { view: renderDocument(data), html, data, path };
}

const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

test("the lesson fixture builds into a page with every section of the reference lesson", async () => {
  const root = await workspace();
  const { view, path } = await buildView(root, "lesson-0001.md");
  assert.equal(path, join(root, ".context", "visuals", "app-intents", "lesson-0001.html"));
  assert.equal(view.title, "Intents and App Shortcuts · lesson");
  assert.equal(view.crumb, '<span class="path">App Intents / </span>Lesson 0001');
  for (const id of ["an-intent-is-a-struct-the-compiler-describes", "an-app-shortcut-gives-it-a-phrase", "try-it", "check-yourself", "next"]) {
    assert.ok(view.bands.includes(`<section class="band" id="${id}"`), id);
    assert.ok(view.toc.includes(`href="#${id}"`), id);
  }
  assert.ok(view.toc.includes('<a href="#top" data-id="top"><b>·</b>'));
  assert.ok(view.hero.includes("Lesson 0001"));
  assert.ok(view.hero.includes("About 12 minutes"));
  assert.ok(view.hero.includes("<strong>Goals:</strong> read and write the smallest useful intent"));
  assert.ok(view.hero.includes("An intent is a struct the compiler describes for the system"));
});

test("the lesson page has its terms, code, callout, diagram, compare, steps, predict, quiz, cites and next rows", async () => {
  const { view } = await buildView(await workspace(), "lesson-0001.md");
  assert.equal(count(view.bands, /class="cells split"/g), 2);
  assert.equal(count(view.bands, /<section class="cell"><header>/g), 7);
  assert.equal(count(view.bands, /<div class="term">/g), 1);
  assert.ok(view.bands.includes('<span class="tk-kw">struct</span>'));
  assert.ok(view.bands.includes('<span class="ln marked">'));
  assert.ok(view.bands.includes('<span class="label text">OpenShortlistsIntent.swift</span>'));
  assert.equal(count(view.bands, /<pre class="shell">/g), 2);
  assert.equal(count(view.bands, /data-copy=/g), 5);
  assert.ok(view.bands.includes('<div class="callout note"><span class="tag">Note</span>'));
  assert.ok(view.bands.includes('<div class="diagram"><header class="l-split" style="--gap: var(--s3)"><span class="label">Diagram</span><button class="copy bare" data-expand'));
  assert.ok(view.bands.includes("</header><svg"));
  assert.equal(count(view.bands, /<button type="button" class="zoom inline" data-asset data-type="image" data-original="lesson-0001\.assets\//g), 1);
  assert.equal(count(view.bands, /class="cmp"/g), 1);
  assert.equal(count(view.bands, /<span class="text yes">/g), 3);
  assert.equal(count(view.bands, /<span class="text no">/g), 1);
  assert.equal(count(view.bands, /<div class="row l-media predict"/g), 1);
  assert.equal(count(view.bands, /<div class="row l-media( predict)?"[^>]*><span class="id">\d<\/span>/g), 4);
  assert.equal(count(view.bands, /class="predict-box l-stack"/g), 1);
  assert.equal(count(view.bands, /<section class="cell question"/g), 6);
  assert.equal(count(view.bands, /<button data-option=/g), 24);
  assert.equal(count(view.bands, /class="quiz-score"/g), 1);
  assert.equal(count(view.bands, /class="cite"/g), 7);
  assert.equal(count(view.bands, /<mark>/g), 1);
  assert.equal(count(view.bands, /<div class="row"><span class="label">(Read next|Keep|Then|Stuck\?)</g), 4);
  assert.ok(view.help.includes("Quiz colours"));
  assert.ok(view.help.includes("examples/0001-open-shortlists.swift"));
  assert.ok(view.help.includes('<a href="index.html">Course map</a>'));
  assert.ok(view.help.includes('<a href="reference-anatomy.html">Anatomy of an intent</a>'));
});

test("building a page again reuses its .assets files instead of copying them twice", async () => {
  const root = await workspace();
  const { path } = await buildView(root, "evidence-pr.md");
  await buildView(root, "evidence-pr.md");
  assert.equal((await readdir(join(dirname(path), "evidence-pr.assets"))).length, 4);
});

test("every page shows and copies its source path", async () => {
  const root = await workspace();
  const { view } = await buildView(root, "note-research.md");
  assert.ok(view.help.includes("Source file"));
  assert.ok(view.help.includes(`data-copy="${join(root, "course", "note-research.md")}"`));
  assert.ok(view.help.includes("<code>course/note-research.md</code>"));
});

test("a document page loads nothing from the network except the fonts link", async () => {
  const { html } = await buildView(await workspace(), "lesson-0001.md");
  assert.ok(!/<script[^>]+src=/i.test(html));
  assert.ok(!/<link[^>]+rel="stylesheet"[^>]+href="(?!https:\/\/fonts\.googleapis\.com)/.test(html));
  assert.ok(!/\bfetch\(|XMLHttpRequest|@import/.test(html));
});

test("the reference sheet has its hero, helper and cross-link", async () => {
  const { view } = await buildView(await workspace(), "reference-anatomy.md");
  assert.ok(view.hero.includes(">Reference<"));
  assert.ok(view.hero.includes("The members, the shortcut and the rules, on one printable page."));
  assert.deepEqual(
    factLabels(view.hero),
    [],
  );
  assert.ok(view.help.includes("Lessons it serves"));
  assert.ok(view.help.includes('<a href="lesson-0001.html">Lesson 0001</a>'));
  assert.ok(view.bands.includes('<div class="callout warn"><span class="tag">Warning</span>'));
  assert.ok(view.bands.includes('<p class="muted">No sources cited.</p>'));
});

test("the course map is built from the folder's frontmatter", async () => {
  const { view } = await buildView(await workspace(), "index.md");
  assert.ok(view.hero.includes(">Course map<"));
  assert.ok(view.hero.includes("Add the smallest useful intent to 99"));
  assert.ok(view.bands.indexOf('id="course-map"') < view.bands.indexOf('id="how-to-use-this-course"'));
  assert.ok(view.bands.includes('<a class="t" href="lesson-0001.html">Intents and App Shortcuts</a>'));
  assert.ok(view.bands.includes('<div class="row planned"><span class="id">02</span><span class="t">Parameters and the app in the background</span>'));
  assert.ok(view.bands.includes('<a class="t" href="reference-anatomy.html">Anatomy of an intent</a>'));
  assert.ok(view.bands.includes('data-score-for="app-intents-0001"'));
  assert.ok(view.help.includes('data-progress="app-intents-0001,app-intents-0002"'));
  assert.deepEqual(
    factLabels(view.hero),
    ["Lessons ready", "Total time"],
  );
});

test("every kind labels its summary, and the header facts leave out counts", async () => {
  const root = await workspace();
  const expected = [
    ["lesson-0001.md", "Goals", ["Time", "Quiz"]],
    ["reference-anatomy.md", "Scope", []],
    ["index.md", "Goals", ["Lessons ready", "Total time"]],
    ["evidence-pr.md", "Claim", ["Verdict", "Claims proven", "Pull request", "Branch"]],
    ["decision-pele.md", "Context", ["Status", "Chosen", "Date"]],
    ["note-research.md", "Summary", ["Source", "Date", "Reading time"]],
  ] as const;
  for (const [file, label, facts] of expected) {
    const { view } = await buildView(root, file);
    assert.ok(view.hero.includes(`<div class="lede text"><p><strong>${label}:</strong> `), file);
    assert.deepEqual(factLabels(view.hero), [...facts], file);
  }
});

test("a lesson's quiz fact shows its last score and jumps to the quiz", async () => {
  const { view } = await buildView(await workspace(), "lesson-0001.md");
  assert.ok(view.hero.includes('<a class="jump" href="#check-yourself"><span class="text"><span data-score-for="app-intents-0001">Not taken</span>'));
});

test("the evidence page has a verdict, claim rows with status, images, output and a before-after pair", async () => {
  const { view, data } = await buildView(await workspace(), "evidence-pr.md");
  assert.ok(view.hero.includes(">Evidence<"));
  assert.ok(view.hero.includes(">Mixed<"));
  assert.ok(view.hero.includes('<a href="https://github.com/example/plugins/pull/42" target="_blank" rel="noopener">#42</a>'));
  assert.ok(view.hero.includes("<code>feat/visualize-needs-card-wrap</code>"));
  assert.equal(count(view.bands, /class="row ev"/g), 4);
  assert.equal(count(view.bands, /<span class="label state">Proven</g), 2);
  assert.ok(view.bands.includes('<span class="label state">Failed<'));
  assert.ok(view.bands.includes('<span class="label state">Waiting for you<'));
  assert.ok(view.bands.includes('<pre class="out">12 passing\n0 failing</pre>'));
  assert.equal(count(view.bands, /data-asset[ >]/g), 6);
  assert.equal(count(view.bands, /data-type="compare"/g), 1);
  assert.equal(count(view.bands, /class="zoom/g), 7);
  assert.equal(count(view.bands, /data-type="gif"/g), 1);
  assert.equal(count(view.bands, /data-type="video"/g), 1);
  assert.equal(count(view.bands, /class="ln (add|del)"/g), 2);
  assert.ok(view.help.includes("Devices"));
  assert.ok(view.help.includes("Safari, 390px"));
  assert.ok(view.help.includes("0.11.5"));
  assert.ok(/data:image\/(jpeg|png);base64,/.test(JSON.stringify(data)));
  assert.equal(count(view.bands, /data-original="evidence-pr\.assets\/[0-9a-f]{16}\.(png|gif|mp4)"/g), 7);
  assert.ok(!view.bands.includes('src="evidence-pr.assets'));
});

test("the decision page shows chosen and rejected options and the decision status", async () => {
  const { view } = await buildView(await workspace(), "decision-pele.md");
  assert.ok(view.hero.includes(">Accepted<"));
  assert.ok(view.hero.includes("2026-11-13"));
  assert.ok(view.hero.includes("Vendor Pele 1.13.0"));
  assert.equal(count(view.bands, /<div class="row chosen">/g), 1);
  assert.equal(count(view.bands, /<div class="row rejected">/g), 2);
  assert.ok(view.help.includes("3 options"));
  assert.ok(view.help.includes('<a href="../app-intents/lesson-0001.html">Lesson 0001</a>'));
});

test("the note page collects its cites into sources and files", async () => {
  const { view } = await buildView(await workspace(), "note-research.md");
  assert.ok(view.hero.includes(">Note<"));
  assert.ok(view.hero.includes("Obsidian 1.15 changelog"));
  assert.ok(view.hero.includes("Pele renders <mark>Mermaid syntax to SVG</mark> without a DOM."));
  assert.equal(count(view.bands, /<ol class="sources-list l-stack"/g), 1);
  assert.equal(count(view.bands, /<li><a href="https:\/\/pele\.run/g), 2);
  assert.ok(view.help.includes("plugins/workspace-harness/core/diagram.mts"));
  assert.ok(view.help.includes(">Sources<"));
});

test("every block type has a renderer, and the print layout hides the rails", async () => {
  assert.deepEqual(Object.keys(BLOCK_RENDERERS).sort(), [...BLOCK_TYPES].sort());
  const template = await assembleDocumentTemplate();
  assert.match(template, /@media print \{[\s\S]*aside\.side, aside\.help, nav\.top, \.lightbox, \.copy, \.prompt \.btn, \.reveal, \.acts, #reply \{ display: none; \}/);
  assert.match(template, /\.band \{ break-before: page; \}/);
});

test("--all builds every document under a folder and names the ones that fail", async () => {
  const root = await workspace();
  await writeFile(join(root, "course", "broken.md"), "---\nkind: note\nid: b\ntitle: Broken\n---\n\n## S\n\n```mermaid\nflowchart LR\n  A --> B\n  B [[[\n```\n");
  await writeFile(join(root, "course", "plain.md"), "# Not a document\n");
  const { built, failed } = await writeAllDocuments(join(root, "course"));
  assert.equal(built.length, 7);
  assert.equal(failed.length, 1);
  assert.match(failed[0]?.message ?? "", /broken\.md line 12: mermaid: Parse error/);
});

test("a missing image fails the build with its path", async () => {
  const root = await workspace();
  await writeFile(join(root, "course", "no-image.md"), "---\nkind: note\nid: n\ntitle: N\n---\n\n## S\n\n```gallery\n![x](gone.png)\n```\n");
  await assert.rejects(writeDocumentPage(join(root, "course", "no-image.md")), new RegExp(`no-image\\.md line 10: Image not found: ${join(root, "course", "gone.png").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
});

async function buildSource(source: string): Promise<{ view: View; html: string }> {
  const root = await workspace();
  await writeFile(join(root, "course", "scratch.md"), source);
  const { view, html } = await buildView(root, "scratch.md");
  return { view, html };
}

const QUESTION = "question: Q?\na: x\nb: y\nanswer: a\nfeedback: f\n";

test("two quiz blocks draw as one quiz: a titled warm-up, numbering across the page, one score footer after the last", async () => {
  const lesson = `---\nkind: lesson\nid: l-2\ntitle: Two quizzes\n---\n\n## Warm-up\n\n\`\`\`quiz\ntitle: Warm-up · from lesson 0002\n${QUESTION}\`\`\`\n\n## Check yourself\n\n\`\`\`quiz\n${QUESTION}---\n${QUESTION}\`\`\`\n`;
  const { view } = await buildSource(lesson);
  assert.equal(count(view.bands, /<section class="cell question"/g), 3);
  assert.deepEqual([...view.bands.matchAll(/data-index="(\d)"/g)].map((match) => match[1]), ["0", "1", "2"]);
  assert.deepEqual([...view.bands.matchAll(/Question (\d)</g)].map((match) => match[1]), ["1", "2", "3"]);
  assert.ok(view.bands.includes("<h3>Warm-up · from lesson 0002</h3>"));
  assert.equal(count(view.bands, /class="quiz-score"/g), 1);
  assert.equal(count(view.bands, /data-retake hidden/g), 1);
  assert.ok(view.bands.indexOf("quiz-score") > view.bands.lastIndexOf('data-index="2"'));
  assert.deepEqual([...view.toc.matchAll(/href="#([^"]+)"[^>]*><b>[^<]*<\/b><span class="nm"[^>]*>[^<]*<\/span><span class="c">([^<]*)</g)].map((match) => [match[1], match[2]]), [["top", ""], ["warm-up", ""], ["check-yourself", "3"]]);
});

test("the copy-button grid stays off quiz questions, so code and bold text flow inside the sentence", async () => {
  const styles = await readFile(join(TEMPLATE_DIR, "components", "doc.css"), "utf8");
  assert.match(styles, /\.row > \.prompt \{ display: grid;/);
  assert.doesNotMatch(styles, /^\s*\.prompt \{/m);
});

test("a quiz question holds code in its prompt and options, highlighted like other code", async () => {
  const lesson = `---\nkind: lesson\nid: l-3\ntitle: Code questions\n---\n\n## Check\n\n\`\`\`\`quiz\nquestion: |\n  What does this print?\n  \`\`\`swift\n  let a = 1\n  \`\`\`\na: One line with \`code\`\nb: |\n  Run \`ls\`:\n  \`\`\`sh\n  ls -la\n  \`\`\`\nanswer: a\nfeedback: f\n\`\`\`\`\n`;
  const { view } = await buildSource(lesson);
  assert.ok(view.bands.includes('<div class="prompt text"><span class="qn">Question 1</span><div class="qblock"><div class="prose"><p>What does this print?</p></div><div class="code"><pre><code><span class="ln"><span class="tk-kw">let</span> a = <span class="tk-num">1</span></span></code></pre></div></div></div>'));
  assert.ok(view.bands.includes('<button data-option="a" class="idle l-media" style="--gap: var(--s3); --align: center"><span class="text">One line with <code>code</code></span></button>'));
  assert.ok(view.bands.includes('<button data-option="b" class="idle l-media" style="--gap: var(--s3); --align: center"><span class="text"><div class="qblock"><div class="prose"><p>Run <code>ls</code>:</p></div><div class="code"><pre class="shell">'));
});

test("details is closed until opened, quote shows its source, and print opens every details", async () => {
  const note = `---\nkind: note\nid: n-3\ntitle: Details\n---\n\n## S\n\n\`\`\`\`details\nsummary: Why \`$IPA\` splits\n\nBody with **bold**.\n\n\`\`\`sh\nls $IPA\n\`\`\`\n\`\`\`\`\n\n\`\`\`quote\nPlain text.\nsource: [Bash](https://example.com)\n\`\`\`\n\n\`\`\`quote\nNo source.\n\`\`\`\n`;
  const { view } = await buildSource(note);
  assert.ok(view.bands.includes('<details class="details"><summary class="l-media" style="--gap: var(--s3); --align: center"><span class="text">Why <code>$IPA</code> splits</span></summary><div class="details-body l-stack" style="--gap: var(--s4)"><div class="prose"><p>Body with <strong>bold</strong>.</p></div><div class="code">'));
  assert.ok(!view.bands.includes("<details class=\"details\" open"));
  assert.ok(view.bands.includes('<figure class="quote l-stack" style="--gap: var(--s2)"><blockquote class="l-stack" style="--gap: var(--s3)"><p>Plain text.</p></blockquote><figcaption class="label"><a href="https://example.com" target="_blank" rel="noopener">Bash</a></figcaption></figure>'));
  assert.ok(view.bands.includes('<figure class="quote l-stack" style="--gap: var(--s2)"><blockquote class="l-stack" style="--gap: var(--s3)"><p>No source.</p></blockquote></figure>'));
  const docSource = await readFile(join(TEMPLATE_DIR, "blocks.js"), "utf8");
  assert.match(docSource, /addEventListener\("beforeprint", \(\) => \{\s+reopened = \[\.\.\.root\.querySelectorAll\("details:not\(\[open\]\)"\)\];\s+reopened\.forEach\(\(details\) => details\.setAttribute\("open", ""\)\);/);
  assert.match(docSource, /addEventListener\("afterprint"/);
});

test("quote uses grey and ink only, and details uses no status colour", async () => {
  const css = await readFile(join(TEMPLATE_DIR, "components", "doc.css"), "utf8");
  const rules = css.split("\n").filter((line) => /^\s*\.(quote|details)/.test(line)).join("\n");
  assert.ok(rules.includes("border-left: var(--hair) solid var(--grey)"));
  assert.doesNotMatch(rules, /var\(--(green|rust|ochre|plum|blue)\)/);
});

test("table headers render inline code, emphasis and links on the page", async () => {
  const { view } = await buildSource("---\nkind: note\nid: n-4\ntitle: Headers\n---\n\n## S\n\n```terms\n| `dirname …` | **Job** |\n| a | b |\n```\n");
  assert.ok(view.bands.includes('<div class="row head"><span class="label text"><code>dirname …</code></span><span class="label text"><strong>Job</strong></span></div>'));
});

test("inline code in a section or cell heading stays code, while the table of contents shows plain text", async () => {
  const { view } = await buildSource("---\nkind: note\nid: n-8\ntitle: Headings\n---\n\n## Calling `open(url)`\n\n### What `open(url)` does | `LSAppCall`\n\nText.\n");
  assert.ok(view.bands.includes("<h2>Calling <code>open(url)</code></h2>"));
  assert.ok(view.bands.includes("<h3>What <code>open(url)</code> does</h3>"));
  assert.ok(view.bands.includes('data-name="Calling open(url)"'));
  assert.ok(!view.toc.includes("<code>"));
});

test("heading and label code keeps its case and code font, and every table cell wraps instead of running into its neighbour", async () => {
  const css = await readFile(join(TEMPLATE_DIR, "components", "doc.css"), "utf8");
  const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
  const headingCode = rule(".band > .sh h2 code, .cell > header h3 code");
  assert.match(headingCode, /text-transform: none/);
  assert.match(headingCode, /var\(--mono\)/);
  assert.match(rule(".label code"), /text-transform: none/);
  const rowCells = rule(".row > *");
  assert.match(rowCells, /min-width: 0/);
  assert.match(rowCells, /overflow-wrap: anywhere/);
  assert.match(css, /\.app \{ overflow-x: clip; \}/, "the section marks on the rails must not widen the page");
  for (const [, columns] of css.matchAll(/grid-template-columns: ([^;]+);/g)) {
    const bareFraction = columns.replace(/minmax\([^()]*\)/g, "").match(/\d*\.?\d+fr/);
    assert.equal(bareFraction, null, `"${columns}" has an fr track that grows to its content; use minmax(0, …fr)`);
  }
});

test("an intro with code becomes the first section, in order, with or without a win", async () => {
  const intro = "Run this first:\n\n```sh\nls\n```\n\nThen read on.\n\n## First\n\nText.\n";
  const lesson = await buildSource(`---\nkind: lesson\nid: l-7\ntitle: Code intro\nwin: do it\n---\n\n${intro}`);
  const panel = lesson.view.bands.slice(0, lesson.view.bands.indexOf("<h2>First</h2>"));
  assert.ok(panel.includes("<h2>Introduction</h2>"));
  assert.ok(!lesson.view.hero.includes("Run this first"));
  assert.ok(panel.includes("Run this first"));
  assert.ok(panel.indexOf("Run this first") < panel.indexOf('class="code"') && panel.indexOf('class="code"') < panel.indexOf("Then read on"));
  const note = await buildSource(`---\nkind: note\nid: n-7\ntitle: Code intro\n---\n\n${intro}`);
  assert.ok(!note.view.hero.includes('<div class="lede text">'));
  assert.ok(!note.view.hero.includes("Run this first"));
  assert.equal(count(note.view.bands, /Run this first/g), 1);
});

test("prose before the first section is the lede, or the first section when a win or mission takes the lede", async () => {
  const lesson = "---\nkind: lesson\nid: l-5\ntitle: Intro\nwin: do the thing\n---\n\nThe **intro** before any section.\n\n## First\n\nText.\n";
  const { view } = await buildSource(lesson);
  assert.ok(view.hero.includes("<strong>Goals:</strong> do the thing"));
  assert.ok(!view.hero.includes("before any section"));
  assert.match(view.bands, /^<section class="band" id="page-introduction"[^>]*><div class="sh"><span class="n">01<\/span><h2>Introduction<\/h2>.*?<p>The <strong>intro<\/strong> before any section\.<\/p>/);
  assert.ok(view.toc.includes('href="#page-introduction"'));
  const index = await buildSource("---\nkind: index\nid: i-5\ntitle: Intro\nmission: learn it\n---\n\nThe course intro.\n");
  assert.ok(index.view.hero.includes("<p><strong>Goals:</strong> learn it</p>") && !index.view.hero.includes("The course intro"));
  assert.ok(index.view.bands.indexOf("The course intro") < index.view.bands.indexOf('id="course-map"'));
  const note = await buildSource("---\nkind: note\nid: n-5\ntitle: Intro\n---\n\nThe intro in the lede.\n\n## First\n\nText.\n");
  assert.ok(note.view.hero.includes('<div class="lede text"><p><strong>Summary:</strong> The intro in the lede.</p></div>'));
  assert.equal(count(note.view.hero, /intro in the lede/g), 1);
  const bare = await buildSource("---\nkind: lesson\nid: l-6\ntitle: Win only\nwin: do it\n---\n\n## First\n\nText.\n");
  assert.ok(!bare.view.bands.includes("Introduction"));
});

async function buildLesson(frontmatter: string, body: string) {
  const root = await workspace();
  const source = join(root, "course", "made.md");
  await writeFile(source, `---\nkind: lesson\nid: made\ntitle: Made "here"\n${frontmatter}---\n\n${body}`);
  const { warnings } = await writeDocumentPage(source);
  return { ...(await buildView(root, "made.md")), warnings, source };
}

const STEPS = "## Steps\n\n```steps\n- Run it.\n```\n";

test("a lesson header shows its abstract, then its ideas as points", async () => {
  const { view } = await buildLesson("abstract: Follow a **tap** to the screen.\nideas:\n  - First idea\n  - Second idea\n", STEPS);
  assert.ok(view.hero.includes('<span class="label">Idea 1</span><p>First idea</p>'));
  assert.ok(view.hero.includes('<span class="label">Idea 2</span><p>Second idea</p>'));
  assert.ok(view.hero.includes('<div class="abstract"><p class="label">Abstract</p><p>Follow a <strong>tap</strong> to the screen.</p></div>'));
  assert.ok(view.hero.indexOf("Follow a") < view.hero.indexOf("First idea"));
});

test("a next row written as prompt: copies the lesson, its file and the question", async () => {
  const { view, source } = await buildLesson("", `${STEPS}\n## Next\n\n\`\`\`next\nThen: Lesson 2\nStuck?: prompt: Why does \`copy()\` **share** storage?\n\`\`\`\n`);
  assert.equal(count(view.bands, /<button type="button" class="btn icon" data-copy=/g), 1);
  assert.ok(view.bands.includes(`data-copy="I'm reading &quot;Made &quot;here&quot;&quot; (${source}).\n\nWhy does copy() share storage?"`));
  assert.ok(view.bands.includes("<code>copy()</code> <strong>share</strong> storage?"));
  await assert.rejects(buildLesson("", "## Next\n\n```next\nStuck?: prompt:\n```\n"), /line \d+: next row "Stuck\?" has an empty prompt/);
});

test("an important callout has its own plum colour", async () => {
  const { view } = await buildLesson("", `${STEPS}\n\`\`\`callout important\nUse iOS 18.\n\`\`\`\n`);
  assert.ok(view.bands.includes('<div class="callout important"><span class="tag">Important</span>'));
  assert.match(await readFile(join(TEMPLATE_DIR, "components", "doc.css"), "utf8"), /\.callout\.important \.tag \{ --c: var\(--plum\); \}/);
});

test("copies of three vault lessons build with their links, quizzes, code and a heading that holds ==", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "vault-lessons-")));
  await mkdir(join(root, ".context"), { recursive: true });
  await cp(VAULT_LESSONS, join(root, "course"), { recursive: true });
  const { built, failed } = await writeAllDocuments(join(root, "course"));
  assert.deepEqual(failed, []);
  assert.equal(built.length, 9);
  const warnings = built.flatMap((page) => page.warnings);
  assert.deepEqual(warnings, []);
  const questions = async (name: string) => {
    const { view } = await buildView(root, join("lessons", name));
    return { view, questions: count(view.bands, /<section class="cell question"/g) };
  };
  const intents = await questions("0001-intents-and-app-shortcuts.md");
  assert.equal(intents.questions, 6);
  assert.ok(intents.view.hero.includes("<strong>Goals:</strong>"));
  assert.ok(intents.view.help.includes('<a href="../reference/anatomy-of-an-intent.html">Anatomy of an intent</a>'));
  const shell = await questions("0011-parameter-expansion.md");
  assert.ok(shell.questions >= 1);
  assert.ok(shell.view.bands.includes("<code>[[ $REQUEST_STATUS == 2?? ]]</code>"));
  const design = await questions("0001-tier-a-tier-b-and-delta-e.md");
  assert.ok(design.questions >= 1);
  assert.equal(count(design.view.bands, /class="quiz-score"/g), 1);
});

test("a tooltip that would run past the viewport edge shifts back inside a 16px gutter", () => {
  assert.equal(tipShift(40, 300, 390), 0);
  assert.equal(tipShift(230, 510, 390), -136);
  assert.equal(tipShift(4, 200, 390), 12);
  assert.equal(tipShift(10, 500, 390), 6);
});

function factLabels(hero: string): string[] {
  return [...hero.slice(hero.indexOf("strip facts")).matchAll(/<span class="label">([^<]+)</g)].map((match) => match[1] ?? "");
}

test("every kind has the same header: title, up to three points, then facts if it has any", async () => {
  const root = await workspace();
  for (const file of ["lesson-0001.md", "reference-anatomy.md", "index.md", "evidence-pr.md", "decision-pele.md", "note-research.md"]) {
    const { hero } = (await buildView(root, file)).view;
    assert.ok(hero.indexOf("<h1") < hero.indexOf("strip points"), file);
    assert.ok(!hero.includes("strip facts") || hero.indexOf("strip points") < hero.indexOf("strip facts"), file);
  }
});

test("a written brief replaces the automatic points, and a wrong one stops the build", async () => {
  const brief = "brief:\n  - The question: Is it **fast**?\n  - The answer: Yes.\n  - The catch: It needs memory.\n";
  const { view } = await buildLesson(`${brief}ideas:\n  - First idea\n`, STEPS);
  assert.ok(view.hero.includes('<span class="label">The question</span><p>Is it <strong>fast</strong>?</p>'));
  assert.ok(!view.hero.includes("First idea"));
  await assert.rejects(buildLesson("brief:\n  - Only one: point\n", STEPS), /brief must be a list of 3 points, each "Label: text"/);
});

test("automatic points are the first sentence of each section that has one", () => {
  const band = (title: string, html: string) => ({ id: title, title, titleHtml: title, label: null, cells: [{ title: null, titleHtml: null, label: null, beside: false, wide: false, blocks: [{ type: "prose" as const, html }] }] });
  assert.deepEqual(
    briefFromBands([
      band("A", '<p>Reads are <span class="tip" tabindex="0"><dfn>slow</dfn><span class="tip-text" role="tooltip">over 1 s</span></span> &amp; costly. More.</p>'),
      band("B", "<p>Rules:</p><ul><li>Keep it small</li></ul>"),
      band("C", ""),
    ]),
    [{ label: "A", html: "Reads are slow &amp; costly." }, { label: "B", html: "Keep it small" }],
  );
});

test("a link to a note that is never built shows as plain text and warns with its line", async () => {
  const root = await workspace();
  await writeFile(join(root, "course", "plain.md"), "# Plain\n");
  const lesson = [
    "---", "kind: lesson", "id: l-9", "title: Dead links", "links:", '  - "[Side note](plain.md)"', "---", "",
    "## S", "", "Read the", "[**long** note](plain.md#Plain) first, then [its source](plain.md){cite}.", "",
    "```sources", "```", "",
  ].join("\n");
  await writeFile(join(root, "course", "scratch.md"), lesson);
  const built = await writeDocumentPage(join(root, "course", "scratch.md"));
  const data = JSON.parse(/<script type="application\/json" id="doc-data">([\s\S]*?)<\/script>/.exec(await readFile(built.path, "utf8"))?.[1] ?? "") as Record<string, unknown>;
  const view = renderDocument(data);
  const warning = (line: number, link: string) => `line ${line}: link ${link} goes to a note with no kind:, so no page is built for it; shown as plain text`;
  assert.deepEqual(built.warnings, [warning(12, "[**long** note](plain.md#Plain)"), warning(12, "[its source](plain.md)"), warning(6, "[Side note](plain.md)")]);
  assert.ok(view.bands.includes("<p>Read the <strong>long</strong> note first, then [its source].</p>"));
  assert.ok(view.bands.includes("No sources cited."));
  assert.ok(view.help.includes('<span class="text">Side note</span>'));
  assert.doesNotMatch(view.help + view.bands, /plain\.(md|html)/);
});
