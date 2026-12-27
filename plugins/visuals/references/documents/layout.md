# Document layout and inline text

Document file layout: sections, cells, frontmatter, inline text, media, and where the built
page goes.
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
- `### ` starts a cell (a headed panel) inside the section; text before the first `###` sits in
  a headerless cell. `{beside}` at the end places the cell beside the previous one (5 : 7 in one
  row); they stack at 1100px or less.
- Everything after ` | ` in a heading is a label shown on the right of that heading.
- Text before the first `## ` is the intro: prose and code blocks only (other blocks go inside a
  section). Prose alone shows under the title in the hero; with a code block, or when `win`
  (lesson) or `mission` (index) in the frontmatter takes the hero, the intro becomes the page's
  first section, "Introduction", at full panel width, in source order.
- `##` and `###` headings and their labels show in capitals, so put class, method and other code
  names in backticks to keep their own capitals: ``### `CAMetalLayer`: Metal draws``. The build warns
  about a plain mixed-case or underscored name that the body writes as code elsewhere.
- `# ` headings are ignored: the title comes from the frontmatter. Deeper headings are an error.
- `<!-- comments -->` are dropped.

## Frontmatter

| Field | Used by | Meaning |
|---|---|---|
| `kind` | all | `lesson`, `reference`, `index`, `evidence`, `decision` or `note`. Without it the file is a plan |
| `id` | all | Stable name; a quiz score is stored under it, so never change it |
| `title` | all | The page title |
| `emoji` | all | One emoji that fits the page's topic, shown before the name in the sidebar. The reader's device draws it, so any emoji that device knows works. Without it the page shows its kind's default; a course icon wins over both |
| `brief` | all | The whole document in exactly three points, a list of `Label: text`, each one short sentence, shown in the header. Labels that fit each kind: [kinds.md](kinds.md). Without it the header takes the first sentence of the first three sections |
| `course` | all | Groups pages: the output folder, the crumb and the course map |
| `number`, `minutes` | lesson | Lesson number and minutes |
| `status` | lesson, reference | `ready` (default) or `planned`; planned rows show but do not link |
| `win` | lesson | What the reader can do afterwards, shown as "Goals: …" |
| `ideas` | lesson | List of the new ideas, shown as the header's points when there is no `brief` |
| `abstract` | lesson | The lesson in two to four sentences, on one line, shown under the goals, below a divider and a centred Abstract title: the problem it starts from, what it looks at, and its conclusion. It must make sense on its own; don't list the goals or ideas again |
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
| `[idempotent]{running it twice gives the same result}` | a term with a dotted underline; its meaning shows on hover, on keyboard focus or on tap, and in brackets when printed |
| `` `code` `` | inline code; `==`, `*` and `[…]` inside it stay as written, also in headings |
| ``` `` a`b `` ``` | inline code containing a backtick: wrap in double backticks (one padding space is dropped) |
| `==marked==` | yellow marker behind the text |
| `[text](https://…)` | link in a new tab |
| `[Label](https://…){cite}` | a small `[Label]` source link; collected by ```` ```sources ```` |
| `[Course map](index.md)` | link to another document's built page |
| `[x](other.md#Some%20Heading)`, `[x](#some-heading)` | link to that `##` section: write the heading text with `%20` for spaces, or its lowercase hyphenated id |
| `[x](plain.md)`, a note with no `kind:` | plain text and a build warning, since no page is built for it; a plan in `.context/plans/`, or a note whose page already exists, still links |
| `![caption](shot.png)` | image, GIF or video: a thumbnail on the page, the original in the viewer |

Name things by their precise term and verb (*idempotent*, *debounce*, *hoist*), not a roundabout
description, and give a term its meaning with `[term]{meaning}` the first time each section uses
it. The meaning is one plain-words phrase; braces can't appear in it.

Mark the one phrase a reader skimming a section must not miss with `==…==`, usually its key
claim or conclusion, at most once per `##` section. Leave a section without a mark when no single
phrase stands out; a mark on every point means none stands out.

HTML in the text is escaped, not rendered. Lists use `- ` or `1. `. A Markdown pipe table (a header
row, a `|---|` row, then one row per line) renders as a data table that scrolls sideways when too
wide; every row needs as many cells as the header, and a pipe inside a cell is written `\|`. The
header row of a `terms` or `compare` table renders inline markdown (code, emphasis, links) like its
other rows.

## Images, GIFs and videos

Prose `![caption](file)`, `gallery`, `diff-images` and the evidence `image` field take the same
files, which must sit next to the document, never at a URL:

| Type | Extensions | On the page | In the viewer |
|---|---|---|---|
| Image | `png`, `jpg`, `jpeg`, `webp`, `heic`, `svg` | thumbnail | the original, zoom and pan |
| GIF | `gif` | first frame with a `GIF` badge | the original, animated, zoom and pan |
| Video | `mp4`, `mov`, `m4v`, `webm` | poster frame with a play badge | native player, plays on open |

`diff-images` takes images and GIFs, not videos. A missing file fails the build with its path.

At build time each original is copied to `<page folder>/<page name>.assets/<content hash>.<ext>`,
so a rebuild never duplicates a file. The page inlines only a thumbnail (longest edge 640px, JPEG,
PNG when the image has transparency) as a data URI; the original loads only when the viewer
opens it. Thumbnails come from macOS `sips` (images, GIF first frame) and `qlmanage` (video
poster). Without them an image is inlined as is and a video gets a plain play tile instead of a
poster; each fallback prints one warning and the build still succeeds. Inlined thumbnails
totalling over 1.5 MB also warn.

Move the `.assets` folder with the page. If it is missing, the viewer keeps the thumbnail and
says "Original not found next to this page" with the expected path and a copy button.

### The viewer

Clicking any image, GIF, video or Mermaid diagram opens one full-screen viewer; a diagram's header
button opens it too. Images, GIFs and diagrams zoom from 0.25× to 8× (wheel or pinch), drag pans,
`+` `-` zoom and `0` fits. A video opens in the native player and plays at once. ← and → step
through every asset on the page in document order, with a counter like "3 of 9" and the caption;
Esc closes and focus returns to what was clicked. A `diff-images` pair opens as one entry with a
slider and a toggle; it zooms, pans and fits like an image, both captures sharing one view so
they stay aligned (Fit uses the larger capture, top-left aligned). `T` still switches the theme
while the viewer is open.

## Where the page goes

In the nearest `.context/` above the source: `.context/visuals/<course or kind>/<name>.html`.
The folder is the course name, or the kind when there is no course, in lowercase with hyphens
(`course: Shell Scripting` → `visuals/shell-scripting/`). `<name>` is the source file's name without `.md`.
Without a `.context/` above it, the first folder above holding `.obsidian/` or `.git` gets one.
Originals sit in `<name>.assets/` beside the page and links between documents are relative, so
the `visuals/` folder can move if each `.assets` folder moves with its page. Deleted pages
rebuild with `render.mts --all <folder>`.
