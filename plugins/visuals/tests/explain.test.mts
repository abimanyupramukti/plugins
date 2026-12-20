import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { writeDocumentPage } from "../core/document-page.mts";
import { type Block, DocumentError, type ExplainScene, parseDocument } from "../core/document.mts";
import { DRAW_CLASSES, EXPLAIN_LOOKS, checkDrawing } from "../core/explain-svg.mts";
import { loadTemplateScripts } from "./load-template-scripts.mts";

const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "template");
const HEADER = "---\nkind: lesson\nid: l-1\ntitle: A lesson\n---\n\n## S\n\n";

const STACK = [
  "```explain",
  "title: What draws a UIView",
  "shape: layers",
  "---",
  "part: UIView",
  "look: touch",
  "note: Takes **touches** and lays out its subviews.",
  "detail: A view draws nothing itself.",
  "deeper: inside-uiview",
  "---",
  "part: CALayer",
  "look: pixels",
  "note: Holds the pixels.",
  "```",
  "",
  "```explain",
  "id: inside-uiview",
  "title: Inside a UIView",
  "shape: nest",
  "context: superview",
  "---",
  "part: frame",
  "mark: offset",
  "note: Where the view sits.",
  "---",
  "part: bounds",
  "mark: origin",
  "note: Its own drawing space.",
  "---",
  "part: subviews",
  "mark: children",
  "note: Children inside the bounds.",
  "```",
  "",
].join("\n");

const FREE = [
  "```explain",
  "title: A round trip",
  "shape: free",
  "size: 420x160",
  "draw: |",
  '  <g data-part="client"><rect class="line" x="20" y="50" width="100" height="60"/><text x="70" y="85" text-anchor="middle">Client</text></g>',
  '  <g data-part="render-server"><rect class="line fill-in" x="300" y="50" width="100" height="60" style="--i: 2"/></g>',
  '  <path class="line march" data-hint="render-server" d="M120 80H300"/>',
  "---",
  "part: Client",
  "note: Sends the request.",
  "---",
  "part: Render server",
  "note: Answers it.",
  "```",
  "",
].join("\n");

interface Explain {
  sceneSvg: (scene: ExplainScene) => string;
  renderExplainBlock: (block: Block) => string;
  explainStepAfter: (step: number, action: string, total: number) => number | null;
  explainCaption: (scene: ExplainScene, step: number, finished: boolean) => string;
  explainDetail: (part: ExplainScene["parts"][number]) => string;
  centeredScrollLeft: (part: { left: number; width: number }, stage: { left: number; scrollLeft: number; scrollWidth: number; clientWidth: number }) => number;
  pageScrollDelta: (part: { top: number; bottom: number }, visible: { top: number; bottom: number }) => number;
  MOTIFS: Record<string, () => string>;
}

const explain = await loadTemplateScripts<Explain & Record<string, unknown>>(
  ["core.js", "explain.js"],
  ["sceneSvg", "renderExplainBlock", "explainStepAfter", "explainCaption", "explainDetail", "centeredScrollLeft", "pageScrollDelta", "MOTIFS"],
);

const keys = await loadTemplateScripts<{ explainKeyIgnored: (event: unknown) => boolean; explainInView: (entries: unknown[]) => boolean }>(
  ["core.js", "explain.js"],
  ["explainKeyIgnored", "explainInView"],
);

function blocks(body: string): Block[] {
  const document = parseDocument(HEADER + body);
  assert.ok(document);
  return [...document.intro, ...document.bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks))];
}

function scenes(body: string): ExplainScene[] {
  return blocks(body).flatMap((block) => (block.type === "explain" ? [block.scene] : []));
}

function failsAt(body: string, line: number, message: RegExp): void {
  assert.throws(() => parseDocument(HEADER + body), (error: unknown) => {
    assert.ok(error instanceof DocumentError, String(error));
    assert.match(error.message, message);
    assert.equal(error.line, line + 8, error.message);
    return true;
  });
}

function explainBody(header: string[], parts: string[][]): string {
  return ["```explain", ...header, ...parts.flatMap((part) => ["---", ...part]), "```", ""].join("\n");
}

const TWO_PARTS = [["part: A", "note: First."], ["part: B", "note: Second."]];

test("an explain block parses its scene, and a deeper scene moves inside the part that opens it", () => {
  const [stack, ...rest] = scenes(STACK);
  assert.equal(rest.length, 0, "the deeper block is not shown on its own");
  assert.ok(stack);
  assert.equal(stack.title, "What draws a UIView");
  assert.equal(stack.shape, "layers");
  assert.deepEqual(stack.parts.map((part) => [part.id, part.name, part.look]), [["uiview", "UIView", "touch"], ["calayer", "CALayer", "pixels"]]);
  assert.equal(stack.parts[0]?.note, "Takes <strong>touches</strong> and lays out its subviews.");
  assert.equal(stack.parts[0]?.detail, "A view draws nothing itself.");
  const inside = stack.parts[0]?.deeper;
  assert.equal(inside?.id, "inside-uiview");
  assert.equal(inside?.context, "superview");
  assert.deepEqual(inside?.parts.map((part) => part.mark), [
    { kind: "offset", labels: ["x", "y"] },
    { kind: "origin", labels: ["0,0"] },
    { kind: "children", labels: [] },
  ]);
  assert.equal(stack.parts[1]?.deeper, null);
});

test("a free scene keeps its checked drawing with the page's classes", () => {
  const [scene] = scenes(FREE);
  assert.ok(scene);
  assert.deepEqual(scene.size, { width: 420, height: 160 });
  assert.deepEqual(scene.parts.map((part) => part.id), ["client", "render-server"]);
  assert.ok(scene.draw?.includes('<rect class="x-line x-fill-in" x="300" y="50" width="100" height="60" style="--i: 2"/>'));
  assert.ok(scene.draw?.includes('<path class="x-line x-march" data-hint="render-server" d="M120 80H300"/>'));
  assert.ok(scene.draw?.includes('<text x="70" y="85" text-anchor="middle">Client</text>'));
});

test("a part may draw its own look on the 100 grid", () => {
  const body = explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", "draw: |", '  <circle class="dot ripple" cx="50" cy="50" r="4"/>'], ["part: B", "note: Second."]]);
  const [scene] = scenes(body);
  assert.equal(scene?.parts[0]?.draw, '<circle class="x-dot x-ripple" cx="50" cy="50" r="4"/>');
});

test("a long detail is a warning, not an error", () => {
  const long = Array.from({ length: 61 }, () => "word").join(" ");
  const document = parseDocument(HEADER + explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", `detail: ${long}`], ["part: B", "note: Second."]]));
  assert.deepEqual(document?.warnings, ["explain part 1 (A) detail is longer than 60 words; split it with deeper:"]);
});

test("a wrong explain block stops the build at its line", () => {
  failsAt(explainBody(["title: T", "shape: pyramid"], TWO_PARTS), 3, /explain shape must be layers, nest, flow, free, found "pyramid"/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A"], ["part: B", "note: Second."]]), 5, /explain part 1 has no note/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A", `note: ${Array.from({ length: 17 }, () => "w").join(" ")}`], ["part: B", "note: Second."]]), 6, /note has 17 words; keep it to 16/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", "look: rocket"], ["part: B", "note: Second."]]), 7, /look "rocket" is not one of touch,/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", "look: tree", "draw: |", "  <rect/>"], ["part: B", "note: Second."]]), 8, /has both look: and draw:/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", "mark: origin"], ["part: B", "note: Second."]]), 7, /mark: belongs to a nest part/);
  failsAt(explainBody(["title: T", "shape: nest"], [["part: A", "note: First.", "mark: offset"], ["part: B", "note: Second."]]), 1, /first part's offset is measured from the outer box; name it with context:/);
  failsAt(explainBody(["title: T", "shape: nest", "context: box"], [["part: A", "note: First.", "mark: origin a b"], ["part: B", "note: Second."]]), 8, /mark: origin takes one label/);
  failsAt(explainBody(["title: T", "shape: flow", "context: box"], TWO_PARTS), 4, /context: names the outer box of a nest/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A", "note: First."]]), 1, /a flow explain block holds 2 to 5 parts, found 1/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A", "note: First."], ["part: a", "note: Second."]]), 1, /parts "A" and "a" both get the id "a"; rename one/);
  failsAt(explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", "deeper: nowhere"], ["part: B", "note: Second."]]), 7, /deeper: "nowhere" names no explain block/);
  failsAt(explainBody(["id: loop", "title: T", "shape: flow"], [["part: A", "note: First.", "deeper: loop"], ["part: B", "note: Second."]]), 8, /deeper: "loop" leads back to this block/);
  failsAt(explainBody(["title: T", "shape: flow", "size: 10x10"], TWO_PARTS), 4, /size: belongs to shape: free/);
  failsAt(explainBody(["title: T", "shape: free", "size: 900x100", "draw: |", '  <g data-part="a"/>'], TWO_PARTS), 4, /size must be WIDTHxHEIGHT up to 800x500/);
  failsAt(explainBody(["title: T", "shape: free", "size: 100x100", "draw: |", '  <g data-part="a"/>'], TWO_PARTS), 6, /no element has data-part="b"/);
  failsAt(explainBody(["title: T", "shape: free", "size: 100x100", "draw: |", '  <g data-part="a"/>', '  <g data-part="b" data-hint="c"/>'], TWO_PARTS), 6, /"c" is not a part/);
  failsAt(["````details", "summary: S", "", explainBody(["title: T", "shape: flow"], TWO_PARTS), "````", ""].join("\n"), 4, /an explain block cannot sit inside another block/);
});

test("a drawing refuses tags, attributes, classes and text the page cannot trust, at its line", () => {
  const drawn = (svg: string) => explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", "draw: |", ...svg.split("\n").map((line) => `  ${line}`)], ["part: B", "note: Second."]]);
  failsAt(drawn('<rect x="1"/>\n<script>alert(1)</script>'), 9, /<script> is not allowed/);
  failsAt(drawn('<rect fill="red" x="1"/>'), 8, /fill is not allowed; colours come from class/);
  failsAt(drawn('<rect onclick="x()"/>'), 8, /onclick is not allowed/);
  failsAt(drawn('<rect class="glow"/>'), 8, /class "glow" is not one of line,/);
  failsAt(drawn('<rect class="ripple"/>'), 8, /ripple works only on a <circle>/);
  failsAt(drawn('<rect x="1em"/>'), 8, /x="1em" must be a number/);
  failsAt(drawn('<path d="M0 0 url(#a)"/>'), 8, /d="M0 0 url\(#a\)" may hold only numbers and path commands/);
  failsAt(drawn('<rect style="fill: red"/>'), 8, /style may only set the stagger/);
  failsAt(drawn('<rect transform="matrix(1 0 0 1 0 0)"/>'), 8, /transform=.* may use translate, scale and rotate/);
  failsAt(drawn("Loose text"), 8, /text "Loose text" must sit inside <text>/);
  failsAt(drawn("<text>a &nbsp; b</text>"), 8, /text may hold &amp; &lt; &gt; &quot; and no other entity/);
  failsAt(drawn("<g>"), 8, /<g> is never closed/);
  failsAt(drawn("<rect x='1'/>"), 8, /a tag the drawing cannot read; quote every attribute with double quotes/);
  failsAt(drawn('<g data-part="a"/>'), 8, /data-part and data-hint belong to a free scene/);
});

test("a drawing keeps comments out and allows only the listed classes", () => {
  assert.equal(checkDrawing('<!-- note --><g class="faint"><line x1="0" y1="0" x2="10" y2="10"/></g>').svg, '<g class="x-faint"><line x1="0" y1="0" x2="10" y2="10"/></g>');
  assert.deepEqual([...DRAW_CLASSES], ["line", "fill", "dot", "faint", "strong", "label", "pulse", "blink", "slide", "fill-in", "ripple", "march"]);
});

test("every built-in look has a picture, and every drawing class and look animation has a rule", async () => {
  assert.deepEqual(Object.keys(explain.MOTIFS).sort(), [...EXPLAIN_LOOKS].sort());
  for (const look of EXPLAIN_LOOKS) {
    assert.match(explain.MOTIFS[look]?.() ?? "", /^<(rect|path|circle|ellipse|polygon)/, look);
  }
  const css = await readFile(join(TEMPLATE_DIR, "components", "explain.css"), "utf8");
  for (const name of DRAW_CLASSES) {
    assert.match(css, new RegExp(`\\.x-${name}\\b`), name);
  }
});

test("the explainer uses ink and grey only, outlines no selected part, and turns motion off on request", async () => {
  const css = await readFile(join(TEMPLATE_DIR, "components", "explain.css"), "utf8");
  assert.doesNotMatch(css, /var\(--(green|rust|ochre|plum|blue)\)/);
  assert.doesNotMatch(css, /\.on[^{]*\{[^}]*\bstroke: var\(--ink\)[^}]*\}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.xp, \.xp \* \{ animation: none !important; transition: none !important; \}/);
  assert.match(css, /@media print \{\s*\.xp-controls, \.xp-stage, \.xp-caption, \.xp-detail \{ display: none !important; \}\s*\.xp-print-list \{ display: block;/);
});

test("each shape draws one clickable group per part, with its looks, edges and marks", () => {
  const [stack] = scenes(STACK);
  assert.ok(stack);
  const layers = explain.sceneSvg(stack);
  assert.equal((layers.match(/data-part="/g) ?? []).length, 2);
  assert.ok(layers.indexOf('data-part="calayer"') < layers.indexOf('data-part="uiview"'), "the top slab is drawn last");
  assert.equal((layers.match(/class="xp-motif" transform="matrix\(/g) ?? []).length, 2);
  assert.match(layers, /style="--xp-max-w: 930px; --xp-min-w: 465px"/);

  const nest = explain.sceneSvg(stack.parts[0]?.deeper as ExplainScene);
  assert.match(nest, /<rect class="xp-context"/);
  assert.match(nest, /<text class="xp-hint-text" x="410" y="24" text-anchor="end">superview<\/text>/);
  assert.deepEqual([...nest.matchAll(/data-hint="([^"]+)"/g)].map((match) => match[1]), ["frame", "bounds"]);
  assert.match(nest, />x<\/text>/);
  assert.match(nest, />y<\/text>/);
  assert.match(nest, />0,0<\/text>/);
  assert.equal((nest.match(/class="m-line x-slide"/g) ?? []).length, 3);

  const flow = explain.sceneSvg({ id: null, title: "F", shape: "flow", context: null, size: null, draw: null, parts: ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase(), note: "n", detail: null, look: null, draw: null, mark: null, deeper: null })) });
  assert.equal((flow.match(/class="xp-edge" data-to="/g) ?? []).length, 2);
  assert.match(flow, /text-anchor="middle" data-fit="72">A<\/text>/);

  const [free] = scenes(FREE);
  assert.ok(free);
  assert.match(explain.sceneSvg(free), /^<svg class="xp-svg" viewBox="0 0 420 160" style="--xp-max-w: 630px; --xp-min-w: 315px" role="img" aria-label="A round trip">/);
});

test("the explainer escapes names and titles it draws", () => {
  const scene: ExplainScene = { id: null, title: 'A "<b>"', shape: "flow", context: null, size: null, draw: null, parts: ["<x>", "&y"].map((name, index) => ({ id: `p${index}`, name, note: "n", detail: null, look: null, draw: null, mark: null, deeper: null })) };
  const svg = explain.sceneSvg(scene);
  assert.match(svg, /aria-label="A &quot;&lt;b&gt;&quot;"/);
  assert.match(svg, />&lt;x&gt;<\/text>/);
  assert.match(svg, />&amp;y<\/text>/);
});

test("arrows, Home and End move through the parts and stop at both ends", () => {
  const { explainStepAfter } = explain;
  assert.equal(explainStepAfter(-1, "ArrowRight", 3), 0);
  assert.equal(explainStepAfter(2, "next", 3), 2);
  assert.equal(explainStepAfter(0, "ArrowLeft", 3), 0);
  assert.equal(explainStepAfter(2, "back", 3), 1);
  assert.equal(explainStepAfter(1, "Home", 3), 0);
  assert.equal(explainStepAfter(0, "End", 3), 2);
  assert.equal(explainStepAfter(0, "x", 3), null);
});

test("the caption names the part, and offers a click only when a part has more to show", () => {
  const [stack] = scenes(STACK);
  assert.ok(stack);
  assert.equal(explain.explainCaption(stack, 0, false), "<b>UIView</b> Takes <strong>touches</strong> and lays out its subviews.");
  assert.match(explain.explainCaption(stack, 1, true), /<span class="xp-hint">Click a part to open it\.<\/span>$/);
  assert.equal(explain.explainCaption(stack, -1, false), "");
  const plain = { ...stack, parts: stack.parts.map((part) => ({ ...part, detail: null, deeper: null })) };
  assert.equal(explain.explainCaption(plain, 1, true), "<b>CALayer</b> Holds the pixels.");
  assert.match(explain.explainDetail(stack.parts[0] as ExplainScene["parts"][number]), /<button class="btn xp-deeper" data-xp="deeper"><span class="text">Go deeper: Inside a UIView<\/span>/);
  assert.equal(explain.explainDetail(stack.parts[1] as ExplainScene["parts"][number]), "");
});

test("the explain block renders its controls, its scene data and a printable list", () => {
  const [block] = blocks(STACK);
  assert.ok(block);
  const html = explain.renderExplainBlock(block);
  assert.match(html, /^<div class="xp l-stack" style="--gap: 0" tabindex="0" role="group" aria-roledescription="explainer" aria-label="What draws a UIView" data-scene="/);
  for (const control of ['data-xp="back" aria-label="Previous part"', 'data-xp="play" aria-label="Play"', 'data-xp="next" aria-label="Next part"']) {
    assert.ok(html.includes(control), control);
  }
  assert.ok(html.includes('<span class="label xp-count">0 / 2</span>'));
  assert.ok(html.includes('<p class="xp-caption text" aria-live="polite"></p><div class="xp-detail l-stack" style="--gap: var(--s3)" hidden></div>'));
  const data = /data-scene="([^"]*)"/.exec(html)?.[1] ?? "";
  const scene = JSON.parse(data.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")) as ExplainScene;
  assert.equal(scene.parts[0]?.deeper?.title, "Inside a UIView");
  assert.match(html, /<ol class="xp-print-list text"><li><b>UIView<\/b> Takes <strong>touches<\/strong> and lays out its subviews\.<div class="text">A view draws nothing itself\.<\/div><ol class="xp-print-list text"><li><b>frame<\/b>/);
});

test("a lesson with an explain block builds into a page that hydrates it", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "explain-")));
  await mkdir(join(root, ".context"), { recursive: true });
  const source = join(root, "lesson.md");
  await writeFile(source, `---\nkind: lesson\nid: l-2\ntitle: Views\ncourse: Views\n---\n\n## The stack\n\n${STACK}`);
  const { path } = await writeDocumentPage(source);
  const html = await readFile(path, "utf8");
  const data = JSON.parse(/<script type="application\/json" id="doc-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "{}") as { bands: { cells: { blocks: Block[] }[] }[] };
  const explainBlocks = data.bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks)).filter((block) => block.type === "explain");
  assert.equal(explainBlocks.length, 1);
  assert.match(html, /function hydrateExplain\(root\)/);
  assert.match(html, /hydrateExplain\(root\);/);
  assert.match(html, /\.xp-print-list \{ display: none; \}/);
});

test("review: a deeper cycle that skips the first scene stops with a line, not a crash", () => {
  const block = (id: string, to: string) => explainBody([`id: ${id}`, "title: T", "shape: flow"], [["part: A", "note: First.", `deeper: ${to}`], ["part: B", "note: Second."]]);
  const body = explainBody(["title: Top", "shape: flow"], [["part: A", "note: First.", "deeper: y"], ["part: B", "note: Second."]]) + block("y", "z") + block("z", "y");
  assert.throws(() => parseDocument(HEADER + body), (error: unknown) => error instanceof DocumentError && /leads back to this block/.test(error.message));
});

test("review: a scene opens from one part only, so the page data cannot multiply", () => {
  const body = explainBody(["title: Top", "shape: flow"], [["part: A", "note: First.", "deeper: d"], ["part: B", "note: Second.", "deeper: d"]]) +
    explainBody(["id: d", "title: D", "shape: flow"], TWO_PARTS);
  failsAt(body, 11, /deeper: "d" is already opened by part A; give each part its own deeper scene/);
});

test("review: the detail word count reads the source, not the highlighted code", () => {
  const code = ["detail: |", "  One line.", "", "  ```swift", ...Array.from({ length: 4 }, (_, index) => `  let value${index} = first + second + third + fourth + fifth`), "  ```"];
  const document = parseDocument(HEADER + explainBody(["title: T", "shape: flow"], [["part: A", "note: First.", ...code], ["part: B", "note: Second."]]).replace("```explain", "````explain").replace(/```\n$/, "````\n"));
  assert.deepEqual(document?.warnings, []);
});

test("review: a crafted transform is refused quickly", () => {
  const started = performance.now();
  assert.throws(() => checkDrawing(`<g transform="${"translate(1) ".repeat(40)}x"/>`), /may use translate, scale and rotate/);
  assert.ok(performance.now() - started < 200);
});

test("review: drawings refuse slide with a transform, and parts inside parts", () => {
  assert.throws(() => checkDrawing('<rect class="slide" transform="translate(4)"/>'), /slide moves the element itself; put the transform on a <g> around it/);
  assert.throws(() => checkDrawing('<g data-part="a"><g data-part="b"/></g>'), /a data-part cannot sit inside another data-part/);
});

test("review: look: in a free scene stops the build", () => {
  failsAt(explainBody(["title: T", "shape: free", "size: 100x100", "draw: |", '  <g data-part="a"/><g data-part="b"/>'], [["part: A", "note: First.", "look: tree"], ["part: B", "note: Second."]]), 10, /in a free scene, draw the part inside the scene's draw: with data-part/);
});

test("review: two names with the same id say so", () => {
  failsAt(explainBody(["title: T", "shape: flow"], [["part: C++", "note: First."], ["part: C#", "note: Second."]]), 1, /parts "C\+\+" and "C#" both get the id "c"; rename one/);
});

test("review: a section that held only deeper scenes is dropped", () => {
  const body = explainBody(["title: Top", "shape: flow"], [["part: A", "note: First.", "deeper: d"], ["part: B", "note: Second."]]) +
    "\n## Deeper\n\n" + explainBody(["id: d", "title: D", "shape: flow"], TWO_PARTS);
  const document = parseDocument(HEADER + body);
  assert.deepEqual(document?.bands.map((band) => band.title), ["S"]);
});

test("review: keys with a modifier, and Enter or Space on a link or button, are left to the browser", () => {
  const { explainKeyIgnored } = keys;
  const target = (tag: string | null) => ({ closest: (selector: string) => (tag !== null && selector.split(", ").includes(tag) ? {} : null) });
  assert.equal(explainKeyIgnored({ key: "ArrowLeft", metaKey: true, target: target(null) }), true);
  assert.equal(explainKeyIgnored({ key: "ArrowLeft", altKey: true, target: target(null) }), true);
  assert.equal(explainKeyIgnored({ key: "Home", ctrlKey: true, target: target(null) }), true);
  assert.equal(explainKeyIgnored({ key: " ", shiftKey: true, target: target(null) }), true);
  assert.equal(explainKeyIgnored({ key: "Enter", target: target("a") }), true);
  assert.equal(explainKeyIgnored({ key: " ", target: target("button") }), true);
  assert.equal(explainKeyIgnored({ key: "ArrowRight", target: target("a") }), false);
  assert.equal(explainKeyIgnored({ key: "Enter", target: target(null) }), false);
});

test("review: autoplay waits until half the explainer is in view", () => {
  assert.equal(keys.explainInView([{ isIntersecting: true, intersectionRatio: 0.01 }]), false);
  assert.equal(keys.explainInView([{ isIntersecting: true, intersectionRatio: 0.5 }]), true);
});

test("review: an element that is itself a hint still animates when shown", async () => {
  const css = await readFile(join(TEMPLATE_DIR, "components", "explain.css"), "utf8");
  for (const name of ["pulse", "blink", "slide", "fill-in", "ripple", "march"]) {
    assert.match(css, new RegExp(`\\.x-${name}\\.on\\b`), name);
  }
});

const fitting = await loadTemplateScripts<{ fitExplainNames: (root: unknown) => void }>(["core.js", "explain.js"], ["fitExplainNames"]);

function sceneWithNames(shape: "layers" | "flow" | "nest", names: string[], look: string | null): ExplainScene {
  const parts = names.map((name, index) => ({ id: `p${index}`, name, note: "n", detail: null, look, draw: null, mark: null, deeper: null }));
  return { id: null, title: "T", shape, context: null, size: null, draw: null, parts } as ExplainScene;
}

function namesAndRoom(svg: string): { name: string; fit: number }[] {
  return [...svg.matchAll(/<text class="xp-name"[^>]*data-fit="([\d.]+)"[^>]*>([^<]+)<\/text>/g)].map((match) => ({ name: match[2] ?? "", fit: Number(match[1]) }));
}

test("every shape gives each part name room for its estimated width, however long the name", () => {
  const long = ["Fragment shader", "Rasterization and depth testing", "Vertex shader output", "Blend"];
  for (const shape of ["layers", "flow", "nest"] as const) {
    for (const look of [null, "pixels"]) {
      const names = shape === "flow" ? long : long.slice(0, 3);
      const placed = namesAndRoom(explain.sceneSvg(sceneWithNames(shape, names, look)));
      assert.equal(placed.length, names.length, `${shape} marks every name with data-fit`);
      for (const { name, fit } of placed) {
        assert.ok(fit >= name.length * 9, `${shape}${look ? " with a look" : ""}: "${name}" needs ${name.length * 9}, has ${fit}`);
      }
    }
  }
});

test("each flow box hugs its own name, down to a minimum width, and the nest keeps its size for short names", () => {
  const flow = explain.sceneSvg(sceneWithNames("flow", ["A", "Fragment shader"], "pixels"));
  const widths = [...flow.matchAll(/<rect class="xp-face" x="([\d.]+)" y="40" width="([\d.]+)"/g)].map((match) => ({ x: Number(match[1]), width: Number(match[2]) }));
  assert.deepEqual(widths, [{ x: 20, width: 96 }, { x: 172, width: 52 + 15 * 9 + 12 }]);
  assert.match(flow, new RegExp(`viewBox="0 0 ${172 + 52 + 15 * 9 + 12 + 20} 132"`));
  const nest = explain.sceneSvg(sceneWithNames("nest", ["A", "B"], null));
  assert.match(nest, /viewBox="0 0 420 312"/);
});

test("fitExplainNames squeezes only a name that renders wider than its room", () => {
  const made = (fit: number, length: number) => {
    const attributes = new Map<string, string>([["data-fit", String(fit)]]);
    return {
      attributes,
      getAttribute: (key: string) => attributes.get(key) ?? null,
      setAttribute: (key: string, value: string) => attributes.set(key, value),
      removeAttribute: (key: string) => attributes.delete(key),
      getComputedTextLength: () => length,
    };
  };
  const wide = made(100, 130);
  const narrow = made(100, 80);
  fitting.fitExplainNames({ querySelectorAll: () => [wide, narrow] });
  assert.equal(wide.attributes.get("textLength"), "100");
  assert.equal(wide.attributes.get("lengthAdjust"), "spacingAndGlyphs");
  assert.equal(narrow.attributes.has("textLength"), false);
});

test("a selected part is centred in the stage without scrolling past either end", () => {
  const stage = { left: 10, scrollLeft: 100, scrollWidth: 900, clientWidth: 300 };
  assert.equal(explain.centeredScrollLeft({ left: 210, width: 100 }, stage), 200);
  assert.equal(explain.centeredScrollLeft({ left: -80, width: 40 }, stage), 0);
  assert.equal(explain.centeredScrollLeft({ left: 780, width: 100 }, stage), 600);
});

test("the page scrolls only as far as it takes to show the selected part", () => {
  const visible = { top: 60, bottom: 500 };
  assert.equal(explain.pageScrollDelta({ top: 100, bottom: 200 }, visible), 0);
  assert.equal(explain.pageScrollDelta({ top: 20, bottom: 120 }, visible), -40);
  assert.equal(explain.pageScrollDelta({ top: 450, bottom: 560 }, visible), 60);
  assert.equal(explain.pageScrollDelta({ top: 100, bottom: 700 }, visible), 40);
});

test("a flow scene with its own drawings gives each the 100 grid at full size, with the name under it", () => {
  const scene = sceneWithNames("flow", ["A", "Render server"], null);
  scene.parts[0]!.draw = '<text x="50" y="50">weak</text>';
  scene.parts[1]!.look = "pixels";
  const svg = explain.sceneSvg(scene);
  const scales = [...svg.matchAll(/class="xp-motif" transform="translate\([\d.,]+\) scale\(([\d.]+)\)"/g)].map((match) => Number(match[1]));
  assert.deepEqual(scales, [1, 1]);
  const boxes = [...svg.matchAll(/<rect class="xp-face" x="([\d.]+)" y="40" width="([\d.]+)" height="([\d.]+)"/g)].map((match) => ({ width: Number(match[2]), height: Number(match[3]) }));
  assert.equal(boxes.length, 2);
  assert.ok(boxes.every((box) => box.width >= 100 && box.height > 120), JSON.stringify(boxes));
  assert.equal([...svg.matchAll(/<text class="xp-name" [^>]*y="(\d+)" text-anchor="middle"/g)].filter((match) => Number(match[1]) > 140).length, 2);
});
