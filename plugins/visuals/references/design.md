# Design rules for visual pages

Every page uses the look in `template/` (`core.html` for the shell, `plan.html` and `plan.js` for
plans, `doc.html` and `doc.js` for documents, `blocks.js` and `components/*.css` for the blocks both
show). Change the template, never one
page; agents fill data and never write a page's CSS or HTML.

## Contents

- Look
- Tokens
- Colour means one thing
- Components
- Layout blocks and guardrails
- Behaviour
- Words

## Look

- Cutting mat: a grid behind everything (16px squares, a heavier line every fifth, faint 45° and
  60° guides, ruler ticks along both rails) that scrolls with the page, with solid panels sitting
  on it and one soft shadow per panel group. The lines stay faint enough to read a title over. No grain, and no glow except on a section title just jumped to; the only gradient is hatching,
  meaning "nothing here yet": unstarted progress bars and placeholder cells.
- Content sits between two rails, at most 1120px wide. Each section starts with a full-width rule,
  with a `+` where it crosses a rail. Panels sit edge to edge and share borders.
  A rule separates stacked rows of panels, panel shadows only fall downwards so every panel keeps one
  even colour, and text fills its panel's width.
- Left: a mini table of contents (number, name, count only). The active section is tinted with a
  2px bar. Right: a helper rail with general information (waiting on you, file, branch,
  type, legend, keys), never details of one item. It hides below 1360px.
- Top bar: breadcrumb, freshness ("Updated Nov 12, 23:50 · 5 min ago", turning orange after a
  day) and one sun/moon button, always on one line: a long breadcrumb ends in "…". At 700px or
  less it shows only the plan name and how long ago; the full text shows on hover.

## Tokens

| Group | Values |
|---|---|
| Spacing | 4, 8, 12, 16, 20, 32, 48 (`--s1`…`--s7`) |
| Shape | one radius 2px, 1px borders, rows 44px, controls 28px (44px on touch screens), diagram nodes at least 36px |
| Type | Mona Sans (condensed, uppercase for headings and big numbers), Martian Mono (uppercase labels, code) |
| Sizes | label 10.5, small 13, body 15, card title 15, section 22, big number 44, page title 56 (40 when long); mono 12, code blocks 12 (11 at 700px or less) |
| Dark | bg `#0a0a0b`, panel `#0e0e10`, ink `#ededed` |
| Light | bg `#d9d8d1`, panel `#e0dfd8`, ink `#121212` (matte, not white) |
| Accent | `data-kind` on `<html>` sets `--accent-hue`; `--accent` adds a fixed lightness per theme, so every kind has similar contrast |

Theme follows the system until the user clicks the toggle, then is remembered (`plan-theme`).
The sidebars button beside it, or `B`, hides both sidebars and lets the content fill the window;
the choice is remembered (`plan-sidebars`). At 1100px or less both are hidden already, so the
button is too.

`assets/tokens.css` holds these tokens as CSS custom properties, light and dark, for HTML made
outside the template. It is generated from the template: after changing a token, run
`node scripts/build-tokens.mts` (it also writes the component kit, see Components); a test
fails while the file is stale.

## Colour means one thing

| Colour | Meaning |
|---|---|
| Green | done, proven, `new` |
| Rust | failed, `stops`, not proven |
| Ochre | waiting for the user, `watch`, `Suggestion` |
| Plum | drift (a file no step lists), assumed, an important callout |
| Blue | questions |
| Grey | not started, blocked, `same`, rejected, unanswered |
| Marker (yellow wash, `--marker`) | marked text: `==text==` and `mark=` lines; only ever behind text, paler than ochre |

The accent (`--accent`) says which kind of page it is: plan teal, reference olive, lesson blue,
course map violet, decision pink, evidence sky, note gold. It fills the kind tag and colours section and
row numbers, hero counts, links, the active contents entry, the `+` marks and the ruler ticks;
never a status, and never the background, which stays neutral.

Code tokens use Xcode's Default (Light) and Default (Dark) syntax colours (`--code-*` in `code.css`):
keywords bold; strings, numbers, comments, types, function calls, attributes, variables and
JSON keys each in their own hue. These hues are code-only, with no status meaning; green and
rust appear in code only on the added and removed lines of a `diff` block.

## Components

Six primitives: **label**, **tag** (outlined, uppercase), **button**, **code**, **cell** (a panel
with optional header, body and footer), **row** (one line in a list). Status icons: filled circle
with a check (done) or cross (failed), a quarter-filled ring (waiting for you), a ring (not
started), a dashed ring (blocked).

For HTML made outside the template, the primitives ship as a kit: `assets/components.css`
(rules copied from `template/core.html`) and `references/components.md` (each primitive's props,
colours and markup, generated from the spec in `core/components.mts`).
`node scripts/build-tokens.mts` rebuilds both; `tests/components.test.mts` fails while
either is stale, a snippet uses an undefined class or a colour outside the meaning table, or the
status icons differ from `template/plan.js`.

Every composite is built from the primitives and listed here. Nothing else ships.

### Page header

The header is the gateway to the page: reading only it tells the reader what the whole document
says. Every kind has the same three rows, full width, drawn by `renderHero` in `blocks.js`:

1. Kind tag with an optional note, title, and a summary that starts with a label for the kind:
   Outcome on a plan, Goals on a lesson. A lesson's abstract follows under a divider and a centred Abstract title.
2. Up to three points that give the document in short.
3. Facts that help the reader decide something: status, progress, dates and links, with a bar
   where something is part done. No counts of what the page holds; a kind with no such fact has no row.

A kind adds its own facts, never its own layout. Cells stretch so no row has a gap.

### Composites

| Composite | Block syntax | Primitives | Colour use | Behaviour |
|---|---|---|---|---|
| Header fact with a bar | plan steps, evidence claims, course lessons | label, stack | status colours | A label, "1 of 3", and one stacked bar, a segment per status sized by count (done first; not started and blocked hatched); hover names each segment |
| Needs card | plan data | cell, tag | status colours | Big number or symbol on the left; title and description wrap under it like a news column; reply buttons in the footer |
| Decision flow | plan `flow` | cell, label | status icons | Root box, a box per outcome, a dashed box for what happens then; SVG connectors redrawn on resize; a tree at 700px or less |
| Code | ```` ```swift title="…" mark=3-5 ```` | code, label, button | Xcode code hues; diff green and rust; marker | Coloured at build time, copy button, shell blocks wrap |
| Quiz | ```` ```quiz ````, optional `title:`, values written `key: \|` for text and code | cell, row, label, code, tag, button | green right, rust wrong pick, grey unanswered, ochre warning that saving is blocked | One try, feedback; several blocks share one score and number questions across the page; each pick is saved per document id, block and question (`q1.2`) so a reload restores it (old flat keys still read on a single-quiz page); one Retake button and score line after the last block; score history kept, last score shown; when the browser cannot save (a sandboxed page), an ochre Warning callout above the first block with the page path in a read-only field, shown once, never when saving works; once finished, a Copy result button beside Retake copies title, id, score, each question marked right or wrong and the date as plain text, falling back to a selected field; warning and buttons hidden in print; two columns becoming one at 700px, where the footer stacks |
| Details | ```` ````details ```` with `summary:` | row, code | ink and grey only | Closed until clicked or Enter; a markdown body with code; opened for print |
| Quote | ```` ```quote ```` with optional `source:` | label | grey rule, ink and grey text | Block quote, source line below (text or link) |
| Gallery | ```` ```gallery ```` | cell, button | none | Thumbnails only, a `GIF` or play badge on animated and video tiles; each opens in the viewer |
| Diff images | ```` ```diff-images ```` | cell, button, label | none | Exactly two captures; one entry in the viewer with Slider and Toggle in a segmented control; in toggle mode a second one picks the capture shown and Space flips it; zoom, pan and Fit like an image |
| Segmented control | built into the viewer's compare controls | button | selected tint (ink 10% over panel) with an ink underline | Two or more segments share one bordered group at the 28px control height; `role="radiogroup"` with an `aria-label`, each segment a `role="radio"` button with `aria-checked`; ← and → move focus between segments, Space or Enter selects; tested by `renderSegmented` and `segmentAfterKey` in `gallery.test.mts` |
| Callout | ```` ```callout note ```` | cell, tag | grey note, plum important, ochre warn, green win | Dashed box with the variant's tag |
| Steps | ```` ````steps ```` | row, code | predict step in ochre | Numbered try-it list; the first step may start with `predict:` |
| Predict | ```` ```predict ```` | cell, button, label | blue | Hides the answer until clicked |
| Terms and compare | ```` ```terms ````, ```` ```compare ```` | row, label | `yes` green, `no` grey | Pipe tables; compare cells can start with `yes:` or `no:` |
| Term tip | `[term]{meaning}` | label | ink and grey only; dotted grey underline | The term in bold ink; its meaning in a small panel above it on hover, keyboard focus or tap; printed in brackets after the term |
| Cite and sources | `[Label](url){cite}`, ```` ```sources ```` | label | blue | Small `[Label]` links, collected into a Sources list |
| Next | ```` ```next ```` | row, label, button | none | Read next, Keep, Then, Stuck rows; a `prompt:` row has a brain icon that copies the lesson title, its path and the text; the icon is hidden in print |
| Options | ```` ```options ```` | row, tag | chosen green, rejected grey | Decision options with their reasons |
| Evidence | ```` ```evidence ```` | row, code, label | status colours | Claim, proof (text, output or image), status icon |
| Explain | ```` ```explain ```` with `title:`, `shape:` and one record per part | cell, button, label | ink and grey only; the selected part is tinted, never outlined | The parts play in turn with a one-line caption (play, pause, ← →, Home, End); a click or Enter opens a part's detail and its Go deeper scene, with a breadcrumb back (Esc) to the part it opened from; buttons and keys scroll the stage and page to the selected part, autoplay only the stage; at 700px or less the controls are a sticky bar at the bottom; keys with a modifier, and Enter or Space on a link or button, stay with the browser; focus stays on the explainer when the scene changes; each part shows its job with a look or a drawing that animates only while selected; layers explode apart, flow arrows pulse, nest offset and origin marks show only with their part; starts playing once half of it is in view; no state on reload; printed as a nested list of parts, notes and details; reduced motion turns animation off |
| Sim | ```` ```sim ```` with `title:`, `scene:`, `size:`, `text:`, `modes:`, `reads:` and an optional question | button, label, cell | line drawings in the page's accent on the cutting mat, ink for the one part to follow; no status colour | Nothing moves until Play; Play, Pause and Again share one button, with Restart and a speed slider; modes are a segmented control (← →); with a question, the other modes open after a guess and the explanation after watching; pointing at or tabbing to a coloured word fades every other part once; it pauses out of view, a reload starts over; one column when the block is 860px or narrower, with the explanation under the figure; printed, the explanation is open and the controls are hidden |
| Diagram | ```` ```mermaid ```` | label, button | tokens only | Rendered to SVG at build time; light and dark follow the page; its header button, or a click on it, opens the viewer |
| Viewer | any image, GIF, video or diagram | button, label | tokens only | One full-screen overlay for every asset: the thumbnail shows until the original loads from `<page>.assets/`; images, GIFs, diagrams and the diff-images pair (both captures in one view, Fit to the larger) zoom 0.25× to 8× (wheel or pinch), drag pans, `+` `-` zoom, `0` fits; a video uses the native player; ← and → step through all assets in document order ("3 of 9"); Esc closes and returns focus; a missing original keeps the thumbnail and shows the expected path with copy |
| Table | a Markdown pipe table in a document's text, or the component kit (`references/components.md`), ported from OpenUI's Table | cell, label | none of its own; status in a cell is a tag or dot | A real `<table>` in a flush cell body: label-style headers over a frame rule, rows at row height divided by line rules, `numeric` cells right-aligned with tabular figures; scrolls sideways inside `table-scroll` when too wide; no sorting |
| Key-value list | none; component kit only (`references/components.md`), ported from OpenUI's EntityList | cell, label | none of its own | The document hero's fact rows: a label over a strong value, a line rule above each, stacked in a cell body; for label and value side by side, use Terms without its header row |
| Placeholder | none; component kit only (`references/components.md`) | cell, label | grey hatching in the frame colour (1.5px lines every 8px), lighter than unstarted progress | A cell that fills an empty slot in Cells: hatched behind an optional centred label on a panel patch, at least three rows tall; no behaviour |
| Metric | none; component kit only (`references/components.md`) | cell, label | none of its own; a change stays in ink | A label over a value in number type and an optional change line with an arrow (↑ ↓ →); the arrow and words give the direction, never a colour |
| Bar chart | none; component kit only (`references/components.md`) | label | none of its own (ink bars) | One series as rows of label, ink bar and value, each bar sized as `--v` over the chart's `--max`; static, no axis or hover; several series go in separate charts |
| Print | none | none | light tokens | No rails or grid, page breaks between sections |

### Adding a composite

Before it ships, a new composite needs block syntax (a section in a
`references/documents/blocks-*.md` file and a row in `references/documents/index.md`), its
primitives, colour use from the meaning table, behaviour, and a test that builds a page with it.
No per-page CSS: its styles live in `template/components/`. Steps, files, tests and checklist:
`references/extending.md`.

## Layout blocks and guardrails

Every component and page part is built from layout blocks plus tokens (`template/components/layout.css`,
catalog entries in `core/components.mts`):

| Block | Use |
|---|---|
| `.l-stack` | children one under another |
| `.l-row` | children side by side, wrapping on a narrow screen |
| `.l-split` | a wrapping row with its ends pushed apart: a title and its actions |
| `.l-media` | a fixed lead (icon, dot, number) and text that takes the rest |
| `.l-grid` | equal columns that drop to one on a phone |
| `.text` | the wrapper for any running text inside a block |

- Knobs are set inline as custom properties with tokens only: `--gap: var(--s2)`, `--align`, `--min`.
  They don't pass to nested blocks; set them on each block that needs them.
- Component CSS keeps the skin (border, padding, type, colour). Layout that only arranges children
  uses a block in the markup instead. A truly special layout (aligned columns, a 12-column span
  grid) stays in the component's CSS and collapses or wraps at 700px.
- A size a token doesn't cover gets its own token in a `:root` block at the top of the component's
  file, named after the component (`--xp-caption-h`).

`tests/design-system.test.mts` fails when:

- a declaration outside `:root` uses raw `px` or a raw colour;
- an interactive element's height doesn't come from `--ctl`, `--row` or `--tap`, or the touch step
  `@media (pointer: coarse) { :root { --ctl: var(--tap); } }` is missing;
- a chosen, pressed or current state isn't painted with `--pick-on`, `--pick-on-ink`, `--pick-soft`
  or `--accent`;
- inline `style` sets anything but a custom property;
- interpolated html lands outside `.text`, `.prose` or a text tag;
- markup uses a class no stylesheet defines, or a layout block has no catalog entry.

Before showing a layout change, run the phone check on the changed pages. It renders them at 393px
in WebKit and lists every element that sticks out of its parent:
`npx -y -p playwright-core@1.56.1 node scripts/phone-check.mts [page.html ...]` (no argument checks
the component catalog).

## Behaviour

- **Jump glow:** going to an item from somewhere else (Waiting on you, Next step in the header) scrolls to it and makes
  only that item glow in its status colour for 3 seconds. The thing the user tapped never glows, and
  neither does a step opened by tapping its own row. Header facts that jump carry a down arrow.
- **Jumps:** a link to a section on the same page makes its title glow blue, fading over 2 seconds; jumping
  again restarts it.
- **Steps** expand in place and collapse on a second click. They keep the plan's order; the first failed or
  waiting step starts open.
- **Needs you:** each item has buttons, and questions a text field. A click adds that reply to one
  message and copies it, so the user pastes once; a second click takes it back.
- **Copy:** every copy action uses `copyButtonHtml` from `core.js`, or `data-copy` with `copyIconHtml` inside
  the button. Its icon turns into a green check for 1.4s, with no tooltip or label change. Pass
  `icon` when another picture fits the job better, such as the brain for prompts.
- **Waiting on you** lists the same items in the same order as Needs you: steps in plan order, files not
  in the plan, then questions.
- **Hover:** one even shade across the whole row, edge to edge.
- Empty sections are hidden, and numbering follows the visible ones.

## Words

- Say what it means for the user: "Step 2 failed", "Not in plan", "Question 1". No internal IDs
  like `S2` in text.
- Done means proven: a step is only green when its `done-when` was checked. A claim without proof
  shows in ochre italics.
