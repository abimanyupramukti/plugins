# Document layout and inline text

How a document file is laid out: sections, cells, frontmatter, inline text, media, and where
the built page goes.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Contents

- File layout
- Frontmatter
- Inline text
- Images, GIFs and videos
- Where the page goes

## File layout

````markdown
---
kind: lesson
id: app-intents-0001
title: Intents and App Shortcuts
---

One or more intro paragraphs: the intro of the page.

## A section | optional label on the right

### A cell | optional label {beside}

Prose and blocks go here.
````

- `## ` starts a section (a band with a number and a left-list entry).
- `### ` starts a cell, a panel with a header, inside the section. Text before the first `###`
  sits in a cell without a header. `{beside}` at the end puts the cell beside the cell before it
  (two cells share a row, 5 : 7); it stacks at 1100px or less.
- Everything after ` | ` in a heading is a label shown on the right of that heading.
- Text before the first `## ` is the intro: prose and code blocks only (other blocks go inside a
  section). Prose alone shows under the title in the hero. When the intro has a code block, or the
  frontmatter has `win` (lesson) or `mission` (index) to take the hero, the intro shows in its own
  panel right under the hero, in source order.
- `# ` headings are ignored: the title comes from the frontmatter. Deeper headings are an error.
- `<!-- comments -->` are dropped.

## Frontmatter

| Field | Used by | Meaning |
|---|---|---|
| `kind` | all | `lesson`, `reference`, `index`, `evidence`, `decision` or `note`. Without it the file is a plan |
| `id` | all | Stable name; a quiz score is stored under it, so never change it |
| `title` | all | The page title |
| `course` | all | Groups pages: the output folder, the crumb and the course map |
| `number`, `minutes` | lesson | Lesson number and minutes |
| `status` | lesson, reference | `ready` (default) or `planned`; planned rows show but do not link |
| `win` | lesson | The win, shown as "Your win: …" |
| `ideas` | lesson | List of the new ideas |
| `example` | lesson | An example file path, shown and copyable in the helper |
| `links` | lesson, reference, decision, note | List of markdown links: `"[Course map](index.md)"`. Links to `.md` files point at their built pages |
| `mission` | index | One sentence for the course |
| `icon` | index | The course's pixel icon, 12 to 48 rows of cells; see `icon.md` |
| `pr`, `branch`, `verdict`, `build`, `devices` | evidence | PR URL, branch, `pass`, `fail` or `mixed`, build or version, list of devices |
| `status`, `date` | decision | `proposed`, `accepted`, `rejected` or `superseded`; the date |
| `date`, `source`, `files` | note | Date, where it came from, list of file paths |

Lists are `key:` followed by `- item` lines, or `[a, b]`.

## Inline text

| Write | Get |
|---|---|
| `**bold**`, `*term*` | bold; a term shown in bold ink |
| `` `code` `` | inline code; `==`, `*` and `[…]` inside it stay as written, also in headings |
| ``` `` a`b `` ``` | inline code that contains a backtick: wrap it in double backticks (one space of padding is dropped) |
| `==marked==` | yellow marker behind the text |
| `[text](https://…)` | link in a new tab |
| `[Label](https://…){cite}` | a small `[Label]` source link; collected by ```` ```sources ```` |
| `[Course map](index.md)` | link to another document's built page |
| `![caption](shot.png)` | image, GIF or video: a thumbnail on the page, the original in the viewer |

HTML in the text is escaped, not rendered. Lists use `- ` or `1. `. The header row of a `terms` or
`compare` table renders the same inline markdown as its other rows: code, emphasis and links.

## Images, GIFs and videos

Prose `![caption](file)`, `gallery`, `diff-images` and the evidence `image` field all take the same
files, which must sit next to the document, never at a URL:

| Type | Extensions | On the page | In the viewer |
|---|---|---|---|
| Image | `png`, `jpg`, `jpeg`, `webp`, `heic`, `svg` | thumbnail | the original, zoom and pan |
| GIF | `gif` | first frame with a `GIF` badge | the original, animated, zoom and pan |
| Video | `mp4`, `mov`, `m4v`, `webm` | poster frame with a play badge | native player, plays on open |

`diff-images` takes images and GIFs, not videos. A missing file fails the build with its path.

At build time each original is copied to `<page folder>/<page name>.assets/<content hash>.<ext>`,
so a rebuild never duplicates a file. The page inlines only a thumbnail (longest edge 640px, JPEG,
PNG when the image has transparency) as a data URI; nothing loads the original until the viewer
opens it. Thumbnails come from macOS `sips` (images, GIF first frame) and `qlmanage` (video
poster). Without them, an image is inlined as it is and a video gets no poster, a plain play
tile; each fallback prints one warning, and the build still succeeds. A warning also appears when
the inlined thumbnails total over 1.5 MB.

Keep the `.assets` folder next to the page when you move it. If it is missing, the viewer keeps
the thumbnail and says "Original not found next to this page" with the expected path and a copy
button.

### The viewer

Clicking any image, GIF, video or Mermaid diagram opens one full-screen viewer; a diagram's header
button opens it too. Images, GIFs and diagrams zoom from 0.25× to 8× (wheel or pinch), drag pans,
`+` `-` zoom and `0` fits. A video opens in the native player and plays at once. ← and → step
through every asset on the page in document order, with a counter like "3 of 9" and the caption;
Esc closes and focus returns to what was clicked. A `diff-images` pair opens as one entry with a
slider and a toggle, and it zooms, pans and fits like an image, both captures sharing one view so
they stay aligned (Fit uses the larger capture, top-left aligned). `T` still switches the theme while the viewer is open.

## Where the page goes

Next to the nearest `.context/` above the source: `.context/visuals/<course or kind>/<name>.html`.
The folder is the course name, or the kind when there is no course, in lowercase with hyphens
(`course: Shell Scripting` → `visuals/shell-scripting/`). `<name>` is the source file's name without `.md`.
Without a `.context/` above it, the first folder above holding `.obsidian/` or `.git` gets one.
Originals sit in `<name>.assets/` next to the page and links to other documents are relative, so
the whole `visuals/` folder can move as long as each `.assets` folder goes with its page. Pages
can be deleted and rebuilt: `render.mts --all <folder>`.
