# Design rules for visual pages

Every page uses the look in `template.html`. Change the template, never one page. Agents fill data;
they never write CSS or HTML for a page.

## Look

- Blueprint: a fixed grid behind everything (96px lines plus 16px dots), with solid panels sitting
  on it and one soft shadow under each panel group. No grain or glow; the only gradient is the
  hatching on unstarted progress bars.
- Content sits between two rails, at most 1120px wide. Each section starts with a full-width rule
  and has a `+` where the rule crosses a rail. Panels sit edge to edge and share borders.
- Left: a mini table of contents with only number, name and count. The active section is tinted
  with a 2px bar. Right: a helper rail with general information (waiting on you, file, branch,
  type, legend, keys), never details of one item. It hides below 1360px.
- Top bar: breadcrumb, freshness ("Updated Nov 12, 23:50 · 5 min ago", turning orange after a
  day) and one sun/moon button, always on one line: a long breadcrumb ends in "…". At 700px or
  less it shows only the plan name and how long ago; the full text shows on hover.

## Tokens

| Group | Values |
|---|---|
| Spacing | 4, 8, 12, 16, 20, 32, 48 (`--s1`…`--s7`) |
| Shape | one radius 2px, 1px borders, rows 44px, controls 28px, diagram nodes at least 36px |
| Type | Mona Sans (condensed, uppercase for headings and big numbers), Martian Mono (uppercase labels, code) |
| Sizes | label 10.5, small 13, body 15, card title 15, section 22, big number 44, page title 56 (40 when long) |
| Dark | bg `#0a0a0b`, panel `#0e0e10`, ink `#ededed` |
| Light | bg `#d9d8d1`, panel `#e0dfd8`, ink `#121212` (matte, not white) |

Theme follows the system until the user clicks the toggle, then is remembered (`plan-theme`).

## Colour means one thing

| Colour | Meaning |
|---|---|
| Green | done, proven, `new` |
| Rust | failed, `stops`, not proven |
| Ochre | waiting for the user, `watch`, `Suggestion` |
| Plum | drift (a file no step lists), assumed |
| Blue | questions, section numbers |
| Grey | not started, blocked, `same` |

## Components

Only these six: **label**, **tag** (outlined, uppercase), **button**, **code**, **cell** (a panel
with optional header, body and footer), **row** (one line in a list). Status icons: filled circle
with a check (done) or cross (failed), a quarter-filled ring (waiting for you), a ring (not
started), a dashed ring (blocked).

Composites built from these:

- **Steps proven:** one stacked bar with a segment per status, sized by its count (done first,
  not started and blocked hatched), and the counts with their icons listed under it. Lengths
  always come from counts, never from made-up percentages.
- **Needs card:** the big number or symbol sits on the left, and the title and description start
  beside it and wrap under it when they are longer, like a news column.
- **Decision flow:** a root box, one box per outcome and a dashed box for what happens then. Boxes
  wrap their text. Connectors are drawn in SVG after layout and redrawn when the flow resizes:
  curves from the root to each outcome, arrows from each outcome to its result. At 700px or less
  it becomes a tree hanging from the root.

## Behaviour

- **Selection:** one item at a time. Every place that shows the item (step row, needs card, helper
  entry) gets the same tint and left bar, fading out over 3 seconds. Selecting again restarts it.
- **Steps** expand in place and collapse on a second click. Failed and waiting steps sort first.
- **Copy:** paths, branches and file names copy on click; the icon turns into a check for 1.4s.
- **Hover:** one even shade across the whole row, edge to edge.
- Sections with nothing to show are hidden, and numbering follows what is shown.

## Words

- Say what it means for the user: "Step 2 failed", "File not in plan", "Question 1". No internal IDs
  like `S2` in text.
- Done means proven: a step is only green when its `done-when` was checked. A claim without proof
  shows in ochre italics.
