import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { COMPONENTS, COMPONENTS_CATALOG_PATH, MEANINGS, STATUS_MEANING, type Status, buildComponentsCatalog, statusIcon } from "../core/components.mts";
import { COMPONENTS_CSS_PATH, buildComponentsCss } from "../core/tokens.mts";

const PLAN_JS = join(dirname(fileURLToPath(import.meta.url)), "..", "template", "plan.js");
const STATUSES = Object.keys(STATUS_MEANING) as Status[];
const LAYOUT_TOKENS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "grid-min"];
const ALLOWED_VARIABLES = new Set([...Object.keys(MEANINGS), ...STATUSES.map((status) => `st-${status}`), "st-on", ...LAYOUT_TOKENS]);

interface FakeNode {
  tag: string;
  attrs: [string, string][];
  kids: FakeNode[];
  setAttribute(name: string, value: unknown): void;
  append(...kids: FakeNode[]): void;
}

function fakeNode(tag: string): FakeNode {
  return {
    tag,
    attrs: [],
    kids: [],
    setAttribute(name, value) {
      this.attrs.push([name, String(value)]);
    },
    append(...kids) {
      this.kids.push(...kids);
    },
  };
}

function serialize(node: FakeNode): string {
  const attrs = node.attrs.map(([name, value]) => ` ${name}="${value}"`).join("");
  return node.kids.length === 0 ? `<${node.tag}${attrs}/>` : `<${node.tag}${attrs}>${node.kids.map(serialize).join("")}</${node.tag}>`;
}

async function templateIcon(): Promise<(status: Status) => string> {
  const source = await readFile(PLAN_JS, "utf8");
  const start = source.indexOf("  function svg(");
  const end = source.indexOf("  const count =");
  assert.ok(start > 0 && end > start, "plan.js still defines svg() and icon() before count");
  const fakeDocument = { createElementNS: (_namespace: string, tag: string) => fakeNode(tag) };
  const icon = new Function("document", "NS", `${source.slice(start, end)}\nreturn icon;`)(fakeDocument, "svg") as (status: Status) => FakeNode;
  return (status) => serialize(icon(status));
}

const classesIn = (markup: string) => [...markup.matchAll(/class="([^"]+)"/g)].flatMap((match) => match[1].split(/\s+/));
const variablesIn = (markup: string) => [...markup.matchAll(/var\(--([\w-]+)\)/g)].map((match) => match[1]);

test("assets/components.css matches the primitives in the template (rebuild with scripts/build-tokens.mts)", async () => {
  assert.equal(await readFile(COMPONENTS_CSS_PATH, "utf8"), await buildComponentsCss());
});

test("references/components.md matches the component spec (rebuild with scripts/build-tokens.mts)", async () => {
  assert.equal(await readFile(COMPONENTS_CATALOG_PATH, "utf8"), buildComponentsCatalog());
});

test("every class a catalog snippet uses is defined in components.css", async () => {
  const css = await buildComponentsCss();
  const defined = new Set([...css.matchAll(/\.([a-z][\w-]*)/g)].map((match) => match[1]));
  for (const component of COMPONENTS) {
    for (const name of classesIn(component.markup)) {
      assert.ok(defined.has(name), `${component.name} uses .${name}, which components.css does not define`);
    }
  }
});

test("catalog snippets take colours only from the meaning table", () => {
  for (const component of COMPONENTS) {
    assert.doesNotMatch(component.markup, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, `${component.name} writes a raw colour`);
    for (const name of variablesIn(component.markup)) {
      assert.ok(ALLOWED_VARIABLES.has(name), `${component.name} uses var(--${name}), which is not a meaning, status colour or layout token`);
    }
    for (const meaning of component.colours) {
      assert.ok(meaning in MEANINGS, `${component.name} lists ${meaning}`);
    }
  }
});

test("statusIcon draws the same SVG as icon() in plan.js", async () => {
  const icon = await templateIcon();
  for (const status of STATUSES) {
    assert.equal(statusIcon(status), icon(status), status);
  }
});

test("the data table ships in the kit with label headers and right-aligned numbers", async () => {
  const css = await buildComponentsCss();
  assert.match(css, /\.table th \{[^}]*font: var\(--t-label\)/);
  assert.match(css, /\.table \.numeric \{[^}]*text-align: right/);
  assert.match(css, /\.table-scroll \{[^}]*overflow-x: auto/);
  const table = COMPONENTS.find((component) => component.name === "Table");
  assert.ok(table, "the catalog lists Table");
  assert.match(table.markup, /<div class="table-scroll"><table class="table">/);
  assert.match(table.markup, /<th class="numeric">/);
});

test("the key-value list ships in the kit as the document page's fact rows", async () => {
  const css = await buildComponentsCss();
  assert.match(css, /\.fact \{[^}]*border-top: var\(--bw\) solid var\(--line\)/);
  assert.match(css, /\.fact \.t \{[^}]*font: var\(--t-strong\)/);
  const list = COMPONENTS.find((component) => component.name === "Key-value list");
  assert.ok(list, "the catalog lists Key-value list");
  assert.match(list.markup, /<div class="fact l-stack"[^>]*><span class="label">[^<]+<\/span><span class="t">/);
});

test("the placeholder cell ships in the kit with grey hatching", async () => {
  const css = await buildComponentsCss();
  assert.match(css, /\.cell\.placeholder \{[^}]*repeating-linear-gradient\(-45deg, var\(--frame\) 0 var\(--placeholder-stripe\), transparent var\(--placeholder-stripe\) var\(--placeholder-pitch\)/);
  const placeholder = COMPONENTS.find((component) => component.name === "Placeholder");
  assert.ok(placeholder, "the catalog lists Placeholder");
  assert.match(placeholder.markup, /<section class="cell placeholder">/);
});

test("the metric ships in the kit with its change in ink", async () => {
  const css = await buildComponentsCss();
  assert.match(css, /\.metric \.value \{[^}]*color: var\(--ink\)/);
  assert.match(css, /\.metric \.delta \{[^}]*color: var\(--ink2\)/);
  const metric = COMPONENTS.find((component) => component.name === "Metric");
  assert.ok(metric, "the catalog lists Metric");
  assert.deepEqual(metric.colours, []);
  assert.match(metric.markup, /<span class="delta">[↑↓→] /);
});

test("the bar chart ships in the kit as one ink series sized by --v over --max", async () => {
  const css = await buildComponentsCss();
  assert.match(css, /\.bar > i \{[^}]*width: calc\(var\(--v\) \/ var\(--max\) \* 100%\)[^}]*background: var\(--ink\)/);
  const chart = COMPONENTS.find((component) => component.name === "Bar chart");
  assert.ok(chart, "the catalog lists Bar chart");
  assert.deepEqual(chart.colours, []);
  assert.match(chart.markup, /<div class="bars" style="--max: \d+">/);
  assert.match(chart.markup, /<div class="bar" style="--v: \d+">/);
});

test("code text drops to 11px on screens 700px wide or less, through one shared token", async () => {
  const tokens = await readFile(join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "tokens.css"), "utf8");
  assert.match(tokens, /@media \(max-width: 700px\) \{\n  :root \{ --fs-code: 11px; \}\n\}/);
});

test("no template style sets a monospace size in pixels outside the shared tokens", async () => {
  const templateDir = join(dirname(fileURLToPath(import.meta.url)), "..", "template");
  const componentNames = (await readdir(join(templateDir, "components"))).filter((name) => name.endsWith(".css"));
  const files = ["core.html", ...componentNames.map((name) => join("components", name))];
  const hardcodedMonoSize = /font:[^;{}]*?(?<![/\d.])\d+(?:\.\d+)?px(?:\/\S+)?\s+var\(--mono\)/g;
  for (const file of files) {
    const offenders = (await readFile(join(templateDir, file), "utf8")).match(hardcodedMonoSize) ?? [];
    assert.deepEqual(offenders, [], `${file} sets a monospace size in px; use --fs-label, --fs-mono or --fs-code`);
  }
});
