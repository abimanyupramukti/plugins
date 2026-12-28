# Document format

Write a markdown file and build it with `scripts/render.mts`; the page comes out in the same look
as a plan. You never write HTML or CSS: every piece is markdown or a fenced block of
`key: value` lines. A bad block stops the build and names its line.

Read this index, then only the file and section you need.

## Contents

- Layout and text
- Blocks
- Kinds

## Layout and text

| Topic | Where |
|---|---|
| Sections (`##`), cells (`###`), labels and `{beside}` | `layout.md` §File layout |
| Frontmatter fields for each kind | `layout.md` §Frontmatter |
| Bold, terms with a hover meaning, inline code, marks, links, citations, pipe tables | `layout.md` §Inline text |
| Images, GIFs and videos, and the viewer | `layout.md` §Images, GIFs and videos |
| Where the built page goes, and rebuilding | `layout.md` §Where the page goes |
| The course icon in the sidebar (`icon.png` or an `icon:` grid), and how to draw one | `icon.md` |

## Blocks

| Block | Fence | Where |
|---|---|---|
| Code | `` ```<language> `` with `title=` and `mark=` | `blocks-lesson.md` §Code |
| Quiz | `quiz` | `blocks-lesson.md` §Quiz |
| Steps and predict | `steps`, `predict` | `blocks-lesson.md` §Steps and predict |
| Next | `next` | `blocks-lesson.md` §Next |
| Callout | `callout note`, `callout important`, `callout warn`, `callout win` | `blocks-text.md` §Callout |
| Details | `details` | `blocks-text.md` §Details |
| Quote | `quote` | `blocks-text.md` §Quote |
| Terms and compare | `terms`, `compare` | `blocks-text.md` §Terms and compare |
| Sources | `sources` | `blocks-text.md` §Sources |
| Gallery and diff-images | `gallery`, `diff-images` | `blocks-media.md` §Gallery and diff-images |
| Mermaid | `mermaid` | `blocks-media.md` §Mermaid |
| Explain, an animated picture of a new topic with parts to open | `explain` | `blocks-explain.md` §Explain |
| Explain shapes: layers, nest, flow, free, and nest marks | `explain` | `blocks-explain.md` §Shapes |
| Explain looks: the built-in picture of each part's job | `explain` | `blocks-explain.md` §Looks |
| Explain going deeper into a part | `explain` | `blocks-explain.md` §Going deeper |
| Explain drawings of your own, in checked SVG | `explain` | `blocks-explain.md` §Drawing your own |
| Rules for a good explain scene | `explain` | `blocks-explain.md` §Rules for a good scene |
| Sim, a figure the reader plays, with a guess first | `sim` | `blocks-sim.md` §Sim |
| Sim scenes: the drawing's file, and what the build checks | `sim` | `blocks-sim.md` §Sim scenes |
| Sim kit: what a scene can draw with | `sim` | `blocks-sim.md` §The sim kit |
| Rules for a good sim | `sim` | `blocks-sim.md` §Rules for a good sim |
| Evidence | `evidence` | `blocks-records.md` §Evidence |
| Options | `options` | `blocks-records.md` §Options |

## Kinds

What each `kind:` shows in its hero and helper rail, and a minimal page of each: `kinds.md` §Kinds
and §A minimal page of each kind.
