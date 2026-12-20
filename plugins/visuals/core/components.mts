import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type Meaning = "green" | "rust" | "ochre" | "plum" | "blue" | "grey";

export const MEANINGS: Record<Meaning, string> = {
  green: "done, proven, new",
  rust: "failed, stops, not proven",
  ochre: "waiting for the user, watch, suggestion",
  plum: "drift, assumed, important",
  blue: "questions",
  grey: "not started, blocked, same, rejected, unanswered",
};

export type Status = "done" | "fail" | "ask" | "todo" | "blocked";

export const STATUS_MEANING: Record<Status, Meaning> = {
  done: "green",
  fail: "rust",
  ask: "ochre",
  todo: "grey",
  blocked: "grey",
};

export interface ComponentProp {
  name: string;
  description: string;
  values?: readonly string[];
}

export interface ComponentSpec {
  name: string;
  description: string;
  props: readonly ComponentProp[];
  colours: readonly Meaning[];
  markup: string;
}

const STATUS_VALUES = Object.keys(STATUS_MEANING) as Status[];
const MEANING_VALUES = Object.keys(MEANINGS) as Meaning[];

export function statusIcon(status: Status, size = 14): string {
  const colour = `var(--st-${status})`;
  const open = `<svg viewBox="0 0 14 14" width="${size}" height="${size}" class="st" aria-hidden="true">`;
  if (status === "done" || status === "fail") {
    const mark = status === "done" ? "M4.3 7.2l1.8 1.8 3.6-3.8" : "M5 5l4 4M9 5l-4 4";
    return `${open}<circle cx="7" cy="7" r="6" fill="${colour}"/><path d="${mark}" fill="none" stroke="var(--st-on)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  const dash = status === "blocked" ? ` stroke-dasharray="2 2"` : "";
  const quarter = status === "ask" ? `<path d="M7 7V1.5A5.5 5.5 0 0 1 12.5 7z" fill="${colour}"/>` : "";
  return `${open}<circle cx="7" cy="7" r="5.5" fill="none" stroke="${colour}" stroke-width="1.5"${dash}/>${quarter}</svg>`;
}

export const COMPONENTS: readonly ComponentSpec[] = [
  {
    name: "Page",
    description: "The page between two rails, at most 1120px wide. The body behind it carries the cutting mat.",
    props: [],
    colours: [],
    markup: `<body>
  <main class="wrap">
    <section class="band hero">…</section>
    <section class="band">…</section>
  </main>
</body>`,
  },
  {
    name: "Layout stack",
    description: "Children one under another with an even gap. The building block for any vertical group.",
    props: [
      { name: "--gap", description: "Optional gap, set inline as a spacing token.", values: ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"] },
      { name: "--align", description: "Optional cross-axis alignment.", values: ["start", "center", "baseline", "end"] },
    ],
    colours: [],
    markup: `<div class="l-stack" style="--gap: var(--s2)"><span class="label">Branch</span><p class="text">feat/visuals-design-system</p></div>`,
  },
  {
    name: "Layout row",
    description: "Children side by side that wrap onto the next line when the screen is narrow. Use it for tags, buttons and facts.",
    props: [
      { name: "--gap", description: "Optional gap, set inline as a spacing token.", values: ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"] },
      { name: "--align", description: "Optional cross-axis alignment.", values: ["start", "center", "baseline", "end"] },
    ],
    colours: [],
    markup: `<div class="l-row"><span class="tag">Plan</span><span class="muted">5 min ago</span><button class="btn">Copy</button></div>`,
  },
  {
    name: "Layout split",
    description: "A wrapping row that pushes its first and last child apart: a title with its actions, a label with its value.",
    props: [
      { name: "--gap", description: "Optional gap, set inline as a spacing token.", values: ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"] },
      { name: "--align", description: "Optional cross-axis alignment.", values: ["start", "center", "baseline", "end"] },
    ],
    colours: [],
    markup: `<div class="l-split"><span class="text">Why the UI tests failed</span><button class="btn">Copy</button></div>`,
  },
  {
    name: "Layout media",
    description: "A fixed lead (icon, dot, number) next to text that takes the rest of the width and wraps.",
    props: [
      { name: "--gap", description: "Optional gap, set inline as a spacing token.", values: ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"] },
      { name: "--align", description: "Optional cross-axis alignment.", values: ["start", "center", "baseline", "end"] },
    ],
    colours: [],
    markup: `<div class="l-media"><span class="dot" style="--c: var(--green)"></span><p class="text">Checks pass on <code>main</code>.</p></div>`,
  },
  {
    name: "Layout grid",
    description: "Equal columns that drop to fewer columns as the screen narrows, down to one on a phone.",
    props: [
      { name: "--min", description: "Optional narrowest column, set inline as a token.", values: ["var(--grid-min)"] },
      { name: "--gap", description: "Optional gap, set inline as a spacing token.", values: ["var(--s2)", "var(--s4)", "var(--s6)"] },
    ],
    colours: [],
    markup: `<div class="l-grid"><p class="text">One</p><p class="text">Two</p><p class="text">Three</p></div>`,
  },
  {
    name: "Text",
    description: "The one wrapper for running text inside any layout block. It wraps long words and inline code instead of pushing the box wider.",
    props: [],
    colours: [],
    markup: `<span class="text"><code>setNeedsDisplay()</code> vs <code>setNeedsDisplay(_:)</code>, and why resizing doesn't redraw</span>`,
  },
  {
    name: "Hero",
    description: "The first section: a kicker line of labels and tags, the page title, an optional lede and a row of facts. Add long to the h1 for a long title.",
    props: [
      { name: "h1", description: "Page title; class long for a long one.", values: ["", "long"] },
      { name: "lede", description: "Optional one-paragraph summary." },
      { name: "meta", description: "Optional row of label and value pairs." },
    ],
    colours: [],
    markup: `<section class="band hero">
  <div class="kicker"><span class="label">Release</span><span class="tag">Plan</span></div>
  <h1>Version 2.4</h1>
  <p class="lede">What ships in this release and what still needs you.</p>
  <div class="meta">
    <div><span class="label">Branch</span><span>release/2.4</span></div>
    <div><span class="label">Updated</span><span>Nov 27, 14:20</span></div>
  </div>
</section>`,
  },
  {
    name: "Section",
    description: "A section after the hero: a full-width rule with a + where it meets each rail, a heading line, then its content (usually Cells).",
    props: [
      { name: "n", description: "Section number, in the page accent." },
      { name: "h2", description: "Section title." },
      { name: "label", description: "Optional note on the right of the heading." },
    ],
    colours: [],
    markup: `<section class="band">
  <div class="sh"><span class="n">01</span><h2>Checklist</h2><span class="label">3 items</span></div>
  <div class="cells">…</div>
</section>`,
  },
  {
    name: "Big number",
    description: "A big green count of what is done or proven, with an optional small total after it.",
    props: [{ name: "small", description: "Optional total, such as / 3." }],
    colours: ["green"],
    markup: `<div class="big"><span class="num">1<small> / 3</small></span><span class="label">Done</span></div>`,
  },
  {
    name: "Cells",
    description: "A group of panels sitting edge to edge with shared borders and one shadow. Stacks into one column at 1100px or less.",
    props: [{ name: "--n", description: "Number of columns, set inline as a custom property." }],
    colours: [],
    markup: `<div class="cells" style="--n: 2">
  <section class="cell">…</section>
  <section class="cell">…</section>
</div>`,
  },
  {
    name: "Cell",
    description: "A panel with an optional header, a body and an optional footer.",
    props: [
      { name: "body", description: "Body variant.", values: ["body", "body flush", "body items"] },
      { name: "header", description: "Optional header with an h3 title and, on the right, a tag or button." },
      { name: "footer", description: "Optional footer for a note or actions." },
    ],
    colours: [],
    markup: `<section class="cell">
  <header><h3>Checks</h3><span class="tag">3 of 5</span></header>
  <div class="body"><p>Body text.</p></div>
  <footer><span class="muted">Updated 5 min ago</span></footer>
</section>`,
  },
  {
    name: "Row",
    description: "One line in a list inside a cell body; the first row has no top border. Lay it out with layout blocks: a lead and text as Layout media, a trailing tag as Layout split.",
    props: [
      { name: "lead", description: "Optional leading slot for a status icon or dot." },
      { name: "t", description: "The row's title, with an optional muted line under it." },
    ],
    colours: [],
    markup: `<div class="cell"><div class="body flush">
  <div class="row l-media">
    <span class="lead">${statusIcon("done")}</span>
    <div class="l-split" style="--gap: var(--s3); --align: start">
      <div class="text"><div class="t">Validate passes</div><div class="muted">claude plugin validate</div></div>
      <span class="tag" style="--c: var(--green)">Done</span>
    </div>
  </div>
</div></div>`,
  },
  {
    name: "Label",
    description: "An uppercase mono label for a field name, a count or a section heading.",
    props: [],
    colours: [],
    markup: `<span class="label">Branch</span>`,
  },
  {
    name: "Muted",
    description: "Small grey text for secondary lines.",
    props: [],
    colours: ["grey"],
    markup: `<span class="muted">5 min ago</span>`,
  },
  {
    name: "Tag",
    description: "An outlined uppercase tag. Its colour, when it has one, is a meaning from the colour table.",
    props: [{ name: "--c", description: "Optional colour, set inline as var(--<meaning>).", values: MEANING_VALUES.map((meaning) => `var(--${meaning})`) }],
    colours: MEANING_VALUES,
    markup: `<span class="tag" style="--c: var(--ochre)">Waiting for you</span>`,
  },
  {
    name: "Button",
    description: "A 28px control, 44px on touch screens. Use primary for the one main action and icon for a square icon button.",
    props: [{ name: "variant", description: "Extra class.", values: ["", "primary", "icon"] }],
    colours: [],
    markup: `<button class="btn">Copy</button>
<button class="btn primary">Run checks</button>`,
  },
  {
    name: "Code",
    description: "Inline code for paths, commands and identifiers.",
    props: [],
    colours: [],
    markup: `<code>plugins/visuals/plugin.json</code>`,
  },
  {
    name: "Dot",
    description: "An 8px status dot, filled or hollow, coloured by a meaning.",
    props: [
      { name: "--c", description: "Colour, set inline as var(--<meaning>).", values: MEANING_VALUES.map((meaning) => `var(--${meaning})`) },
      { name: "hollow", description: "Extra class for an outlined dot." },
    ],
    colours: MEANING_VALUES,
    markup: `<span class="dot" style="--c: var(--green)"></span>
<span class="dot hollow" style="--c: var(--grey)"></span>`,
  },
  {
    name: "Status icon",
    description: "The step status icon: filled check (done), filled cross (failed), quarter-filled ring (waiting for you), ring (not started), dashed ring (blocked).",
    props: [{ name: "status", description: "Which icon.", values: STATUS_VALUES }],
    colours: STATUS_VALUES.map((status) => STATUS_MEANING[status]),
    markup: STATUS_VALUES.map((status) => statusIcon(status)).join("\n"),
  },
  {
    name: "Callout",
    description: "A boxed aside with its variant's tag: a note (grey), something the reader must know (important, plum), a warning (ochre) or a goal (green). Goes in a cell body.",
    props: [{ name: "variant", description: "Extra class; the tag text matches it.", values: ["", "important", "warn", "win"] }],
    colours: ["grey", "plum", "ochre", "green"],
    markup: `<div class="callout"><span class="tag">Note</span><div class="callout-body"><p>The release notes are drafted.</p></div></div>
<div class="callout important"><span class="tag">Important</span><div class="callout-body"><p>Version 2.4 needs iOS 18 or later.</p></div></div>
<div class="callout warn"><span class="tag">Warning</span><div class="callout-body"><p>Approving ships 2.4 to every user.</p></div></div>
<div class="callout win"><span class="tag">Goals</span><div class="callout-body"><p>Ship a build without opening the browser.</p></div></div>`,
  },
  {
    name: "Details",
    description: "A closed row that opens on click or Enter to show more. Uses the browser's own details element, so it needs no script. Goes in a cell body.",
    props: [{ name: "summary", description: "The always-visible line." }],
    colours: [],
    markup: `<details class="details"><summary class="l-media" style="--gap: var(--s3); --align: center"><span class="text">Why the UI tests failed</span></summary><div class="details-body l-stack" style="--gap: var(--s4)"><p>The login screen's button moved, so the test could not tap it.</p></div></details>`,
  },
  {
    name: "Quote",
    description: "A block quote with a grey rule and an optional source line under it.",
    props: [{ name: "figcaption", description: "Optional source, as text or a link." }],
    colours: ["grey"],
    markup: `<figure class="quote l-stack" style="--gap: var(--s2)"><blockquote class="l-stack" style="--gap: var(--s3)"><p>Ship when the login screen passes.</p></blockquote><figcaption class="label">Release checklist</figcaption></figure>`,
  },
  {
    name: "Steps list",
    description: "A numbered list of things to do, in a flush cell body. The first step can be a prediction, numbered in ochre.",
    props: [{ name: "predict", description: "Extra row class for a predict-first step.", values: ["", "predict"] }],
    colours: ["blue", "ochre"],
    markup: `<section class="cell"><div class="body flush"><div class="steps-list">
  <div class="row l-media predict" style="--gap: var(--s3)"><span class="id">1</span><div class="l-stack" style="--gap: var(--s3)"><p>Guess which test fails before you run it.</p></div></div>
  <div class="row l-media" style="--gap: var(--s3)"><span class="id">2</span><div class="l-stack" style="--gap: var(--s3)"><p>Run <code>make ui-test</code>.</p></div></div>
</div></div></section>`,
  },
  {
    name: "Terms",
    description: "A two-column list of terms and their meanings, with a label header. Goes in a cell body; one column at 700px or less.",
    props: [{ name: "head", description: "Header row class; its cells are labels." }],
    colours: [],
    markup: `<div class="term">
  <div class="row head"><span class="label text">Term</span><span class="label text">Meaning</span></div>
  <div class="row"><span class="text">Drift</span><span class="text">A changed file that no step lists</span></div>
</div>`,
  },
  {
    name: "Compare",
    description: "A comparison table: a first column of things, then one column per option, cells marked yes (green) or no (grey). Goes in a flush cell body.",
    props: [
      { name: "--cols", description: "Number of option columns, set inline." },
      { name: "cell", description: "Option cell class.", values: ["", "yes", "no"] },
    ],
    colours: ["green", "grey"],
    markup: `<section class="cell"><div class="body flush"><div class="cmp" style="--cols: 2">
  <div class="row head"><span></span><span class="label text">Kit</span><span class="label text">Hand-written</span></div>
  <div class="row"><span class="t text">Matches the template</span><span class="text yes">Yes</span><span class="text no">No</span></div>
</div></div></section>`,
  },
  {
    name: "Code block",
    description: "A titled block of code, one span per line with no newlines between them. Lines can be marked (yellow wash), added (green) or removed (rust); shell adds wrapping. Without build-time colouring, lines stay plain.",
    props: [
      { name: "pre", description: "Extra class for a shell block that wraps.", values: ["", "shell"] },
      { name: "ln", description: "Line class.", values: ["ln", "ln marked", "ln add", "ln del"] },
    ],
    colours: ["green", "rust"],
    markup: `<div class="code"><header class="l-split" style="--gap: var(--s3)"><span class="label text">plugin.json</span></header><pre><code><span class="ln">{</span><span class="ln del">  "version": "0.2.0"</span><span class="ln add">  "version": "0.3.0"</span><span class="ln">}</span></code></pre></div>`,
  },
  {
    name: "Progress bar",
    description: "One stacked bar with a segment per status, sized by its count, then the counts with their icons. Order: done, failed, waiting, blocked, not started; blocked and not started are hatched. Goes in a cell body, usually under a Big number.",
    props: [
      { name: "--n", description: "A segment's count, set inline." },
      { name: "--c", description: "A segment's colour, set inline.", values: STATUS_VALUES.map((status) => `var(--st-${status})`) },
      { name: "hatch", description: "Extra segment class for blocked and not started." },
    ],
    colours: STATUS_VALUES.map((status) => STATUS_MEANING[status]),
    markup: `<div class="stack" role="img" aria-label="1 done, 1 failed, 1 waiting for you, 2 not started">
  <i style="--n: 1; --c: var(--st-done)"></i><i style="--n: 1; --c: var(--st-fail)"></i><i style="--n: 1; --c: var(--st-ask)"></i><i class="hatch" style="--n: 2; --c: var(--st-todo)"></i>
</div>
<div class="counts">
  <span>${statusIcon("done", 12)}<b>1</b><span class="muted">Done</span></span>
  <span>${statusIcon("fail", 12)}<b>1</b><span class="muted">Failed</span></span>
  <span>${statusIcon("ask", 12)}<b>1</b><span class="muted">Waiting for you</span></span>
  <span>${statusIcon("todo", 12)}<b>2</b><span class="muted">Not started</span></span>
</div>`,
  },
  {
    name: "Needs card",
    description: "A cell for one thing that needs the user: a tag naming it, a big number or symbol on the left with the title and detail wrapping beside it, and the next action in the footer. Set its colour by meaning: rust failed, ochre waiting for an OK, plum drift, blue questions. Place several in Cells.",
    props: [{ name: "--c", description: "The card's meaning colour, set inline on the cell and its tag.", values: ["var(--rust)", "var(--ochre)", "var(--plum)", "var(--blue)"] }],
    colours: ["rust", "ochre", "plum", "blue"],
    markup: `<div class="cells" style="--n: 2">
  <section class="cell need" style="--c: var(--rust)">
    <header><span class="tag" style="--c: var(--rust)">UI tests failed</span></header>
    <div class="body"><span class="num">✕</span><div><div class="t">Login screen test</div><div class="muted">The sign-in button moved, so the test could not tap it.</div></div></div>
    <footer><span class="label">Next: Re-run check</span></footer>
  </section>
  <section class="cell need" style="--c: var(--ochre)">
    <header><span class="tag" style="--c: var(--ochre)">Release needs approval</span></header>
    <div class="body"><span class="num">OK?</span><div><div class="t">App Store release</div><div class="muted">Waiting for you to approve it.</div></div></div>
    <footer><span class="label">Next: Approve</span></footer>
  </section>
</div>`,
  },
  {
    name: "Table",
    description: "A data table: label headers, rows at row height, numbers right-aligned. Goes in a flush cell body; wrap it in table-scroll so a wide table scrolls sideways. Put status in a cell as a tag or dot; the table has no colour of its own and no sorting.",
    props: [
      { name: "numeric", description: "Class on th and td of a number column.", values: ["", "numeric"] },
      { name: "table-scroll", description: "Wrapper that scrolls a wide table sideways." },
    ],
    colours: [],
    markup: `<section class="cell"><div class="body flush"><div class="table-scroll"><table class="table">
  <thead><tr><th>Check</th><th>Owner</th><th class="numeric">Minutes</th><th>Status</th></tr></thead>
  <tbody>
    <tr><td>Build</td><td><code>ci/build</code></td><td class="numeric">6</td><td><span class="tag" style="--c: var(--green)">Done</span></td></tr>
    <tr><td>UI tests</td><td><code>ci/ui-test</code></td><td class="numeric">14</td><td><span class="tag" style="--c: var(--rust)">Failed</span></td></tr>
    <tr><td>App Store release</td><td>You</td><td class="numeric">–</td><td><span class="tag" style="--c: var(--ochre)">Waiting for you</span></td></tr>
  </tbody>
</table></div></div></section>`,
  },
  {
    name: "Key-value list",
    description: "Facts as a label over a strong value, a line rule above each, stacked in a cell body; a value can be several spans. For label and value side by side, use Terms without its header row.",
    props: [{ name: "t", description: "One value; repeat it for several values under one label." }],
    colours: [],
    markup: `<section class="cell"><div class="body">
  <div class="fact l-stack" style="--gap: var(--s1)"><span class="label">Version</span><span class="t">2.4</span></div>
  <div class="fact l-stack" style="--gap: var(--s1)"><span class="label">Branch</span><span class="t"><code>release/2.4</code></span></div>
  <div class="fact l-stack" style="--gap: var(--s1)"><span class="label">Owners</span><span class="t">Build team</span><span class="t">QA</span></div>
</div></section>`,
  },
  {
    name: "Placeholder",
    description: "A hatched cell that fills an empty slot in Cells, so a row never shows bare mat. Hatching means nothing here yet, as on unstarted progress; the label is optional.",
    props: [{ name: "label", description: "Optional centred note, such as what will go here." }],
    colours: ["grey"],
    markup: `<div class="cells" style="--n: 3">
  <section class="cell"><div class="body"><p>Build passed.</p></div></section>
  <section class="cell placeholder"><span class="label">Test report</span></section>
  <section class="cell placeholder"></section>
</div>`,
  },
  {
    name: "Metric",
    description: "One measured value with its label and, optionally, its change. The value and the change stay in ink: a rise is not good or bad by colour, so the arrow and the words carry the direction. For a count of what is done, use Big number.",
    props: [
      { name: "delta", description: "Optional change line: an arrow, the amount and what it compares with.", values: ["↑", "↓", "→"] },
    ],
    colours: [],
    markup: `<div class="cells" style="--n: 2">
  <section class="cell"><div class="body"><div class="metric l-stack" style="--gap: var(--s2)"><span class="label">Crash-free sessions</span><span class="value">99.2%</span><span class="delta">↑ 0.4 pts vs last week</span></div></div></section>
  <section class="cell"><div class="body"><div class="metric l-stack" style="--gap: var(--s2)"><span class="label">Build time</span><span class="value">14 min</span><span class="delta">↓ 3 min vs last week</span></div></div></section>
</div>`,
  },
  {
    name: "Bar chart",
    description: "A static chart of one series: a label, an ink bar sized by its value, then the value, one row each. Set the largest value as --max on the chart and each value as --v on its bar. One series only; there is no category palette, so several series go in separate charts.",
    props: [
      { name: "--max", description: "The largest value, set inline on bars." },
      { name: "--v", description: "A bar's value, set inline on bar." },
    ],
    colours: [],
    markup: `<section class="cell"><div class="body"><div class="bars" style="--max: 14">
  <div class="bar" style="--v: 6"><span class="label text">Build</span><i></i><span class="value">6 min</span></div>
  <div class="bar" style="--v: 14"><span class="label text">UI tests</span><i></i><span class="value">14 min</span></div>
  <div class="bar" style="--v: 2"><span class="label text">Lint</span><i></i><span class="value">2 min</span></div>
</div></div></section>`,
  },
];

export const COMPONENTS_CATALOG_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "references", "components.md");

export function buildComponentsCatalog(): string {
  const meaningRows = MEANING_VALUES.map((meaning) => `| \`var(--${meaning})\` | ${MEANINGS[meaning]} |`);
  return [
    "# Component kit for other HTML",
    "",
    "Generated from `core/components.mts` by `node scripts/build-tokens.mts`. Change the spec, never this file.",
    "",
    "Use it for HTML made outside the template (an Artifact, a preview page, a chart). Pick a",
    "component below and copy its markup; write CSS only for layout (grid, flex, widths, gaps with",
    "`--s1`…`--s7`), never for colour, type, borders or radius.",
    "",
    "## Contents",
    "",
    "- Setup",
    "- Colours",
    ...COMPONENTS.map((component) => `- ${component.name}`),
    "",
    "## Setup",
    "",
    "Inline both files, in this order, in the page's `<style>`: `../assets/tokens.css`, then",
    "`../assets/components.css` (paths from this file). They style `body` (grid background, ink,",
    "body type), so the page needs no base CSS of its own. Build it as a Page holding Sections, and",
    "put Cells inside a Section: its padding is what `.cells` pulls out to, to meet the rails.",
    "",
    "## Colours",
    "",
    "A colour always means one thing (`references/design.md` §Colour means one thing). Components",
    "without status use ink and grey only.",
    "",
    "| Value | Means |",
    "|---|---|",
    ...meaningRows,
    "",
    ...COMPONENTS.flatMap(catalogSection),
  ].join("\n");
}

function catalogSection(component: ComponentSpec): string[] {
  const props = component.props.length === 0
    ? ["No props."]
    : [
        "| Prop | Values | Use |",
        "|---|---|---|",
        ...component.props.map((prop) => `| \`${prop.name}\` | ${prop.values ? prop.values.map((value) => (value ? `\`${value}\`` : "none")).join(", ") : "–"} | ${prop.description} |`),
      ];
  const colours = component.colours.length === 0 ? "none of its own (ink and grey)" : [...new Set(component.colours)].join(", ");
  return [
    `## ${component.name}`,
    "",
    component.description,
    "",
    ...props,
    "",
    `Colours: ${colours}.`,
    "",
    "```html",
    component.markup,
    "```",
    "",
  ];
}
