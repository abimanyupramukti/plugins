import assert from "node:assert/strict";
import { test } from "node:test";
import { type Block, parseDocument } from "../core/document.mts";

const HEADER = "---\nkind: note\nid: n-1\ntitle: A note\n---\n";

function parse(body: string) {
  const document = parseDocument(HEADER + body);
  assert.ok(document);
  return document;
}

function blocksOf(body: string): Block[] {
  return parse(body).bands.flatMap((band) => band.cells.flatMap((cell) => cell.blocks));
}

test("==marker== keeps its characters inside code spans, headings and code blocks", () => {
  const document = parse("Intro `a == b` and ==shout==.\n\n## Right of `==` in `[[ ]]`\n\nText `x == y` and `==z==` plus ==w==.\n\n```sh\n[[ a == b ]] ==x==\n```\n\n### Cell `==`\n");
  assert.equal(document.lede, "<p>Intro <code>a == b</code> and <mark>shout</mark>.</p>");
  assert.equal(document.bands[0]?.title, "Right of == in [[ ]]");
  assert.equal(document.bands[0]?.id, "right-of-in");
  assert.equal(document.bands[0]?.cells.at(-1)?.title, "Cell ==");
  const [prose, code] = document.bands[0]?.cells[0]?.blocks ?? [];
  assert.equal((prose as { html: string }).html, "<p>Text <code>x == y</code> and <code>==z==</code> plus <mark>w</mark>.</p>");
  assert.equal((code as { raw: string }).raw, "[[ a == b ]] ==x==");
  assert.ok((code as { html: string }).html.includes("[[ a == b ]] ==x=="));
});

test("inline code can hold a backtick with a double-backtick span", () => {
  const [prose] = blocksOf("## S\n\nUse `` a`b `` or ``` x``y ``` or `` ` `` and `plain`.\n");
  assert.equal(
    (prose as { html: string }).html,
    "<p>Use <code>a`b</code> or <code>x``y</code> or <code>`</code> and <code>plain</code>.</p>",
  );
  assert.equal(parse("## A `` x`y `` b\n").bands[0]?.title, "A x`y b");
  assert.equal((blocksOf("## S\n\n` pad ` stays\n")[0] as { html: string }).html, "<p><code> pad </code> stays</p>");
});

test("table header cells render the same inline markdown as the body cells", () => {
  const [terms, compare] = blocksOf("## S\n\n```terms\n| `Member` | *Job* |\n| a | b |\n```\n\n```compare\n| | [Docs](https://example.com) | `X` & **Y** |\n| row | yes: a | no: b |\n```\n") as [Extract<Block, { type: "terms" }>, Extract<Block, { type: "compare" }>];
  assert.deepEqual(terms.header, ["<code>Member</code>", "<em>Job</em>"]);
  assert.deepEqual(compare.header, ["", '<a href="https://example.com" target="_blank" rel="noopener">Docs</a>', "<code>X</code> &amp; <strong>Y</strong>"]);
});

test("[term]{meaning} renders a focusable term with its meaning as a tooltip", () => {
  const document = parse("A step is [idempotent]{running it twice gives the `same` result} here.\n\n## Uses [hoist]{move to the top} in a heading\n");
  assert.equal(
    document.lede,
    '<p>A step is <span class="tip" tabindex="0"><dfn>idempotent</dfn><span class="tip-text" role="tooltip">running it twice gives the <code>same</code> result</span></span> here.</p>',
  );
  assert.equal(document.bands[0]?.title, "Uses hoist in a heading");
});

test("[term]{cite} without a link fails with its line", () => {
  assert.throws(() => parse("## S\n\nSee [Docs]{cite}.\n"), /line \d+: term "Docs" needs its meaning/);
});

test("links and citations still win over term tips", () => {
  const [prose] = blocksOf("## S\n\nRead [Docs](https://a.b){cite} and [x](https://c.d).\n");
  const html = (prose as { html: string }).html;
  assert.ok(html.includes('<a class="cite"'));
  assert.ok(!html.includes("tip"));
});
