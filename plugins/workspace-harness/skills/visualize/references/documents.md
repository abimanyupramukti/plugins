# Document format

Write a markdown file, build it with `scripts/visualize.mts`, and the page appears in the same look
as a plan. You never write HTML or CSS. Every piece below is markdown or a fenced block with
`key: value` lines. A bad block stops the build and names its line.

## Contents

- File layout
- Frontmatter
- Inline text
- Images, GIFs and videos
- Blocks
- Kinds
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

## Blocks

### Code

````markdown
```swift title="OpenShortlistsIntent.swift" mark=2-3
struct OpenShortlistsIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Shortlists"
}
```
````

Coloured languages: `swift`, `objc` (also `m`, `mm`, `objective-c`), `sh`, `bash`, `zsh`, `json`, `ts`, `js`, `diff`. Any other
language gets a generic colouring of strings, numbers, comments, common keywords and calls; `text`,
`txt`, `plain`, `output`, `console`, `log` and a fence with no language stay plain.
`title="…"` and `mark=3-5,8` (lines to highlight) go on the first line; both are optional. Every
block has a copy button. Shell blocks wrap their lines.

### Quiz

A document may hold any number of `quiz` blocks, for example a one-question warm-up and the final
check. They share one score: the left list shows the total count (on the section of the last
quiz), questions are numbered across the page, and the score line and the Retake button appear once,
after the last quiz.

Questions are separated by `---`. Each has `question`, options `a:` to `d:` (two or more),
`answer` (the letter) and `feedback`. The first question of a block may start with `title:`, shown as
the block's header (for example `title: Warm-up · from lesson 0002`). Keep the options the same
length: the build warns when their word counts differ.

The browser saves each pick as it happens, so reloading the page restores the answers, the right
and wrong marks, the feedback and the running score. Picks are saved under `quiz-answers:<id>`
keyed by block and question (`q1.2` is the second question of the first quiz block), so adding
questions to one block never moves the picks of another; inserting or reordering whole blocks does
shift the block numbers. A page with one quiz block also accepts the old keys (`0`, `1`, …).
Picks that no longer match the quiz are ignored. The finished attempt goes into the score history
once. One Retake button in the score footer clears the saved picks of every quiz and reopens every
question; the history stays, so the last finished score still shows, and a retake left unfinished
adds nothing to it.

````markdown
```quiz
title: Warm-up · from lesson 0002
question: Which file does Siri read to learn about an intent?
a: The app's Info.plist
b: The build metadata
c: The store listing
d: The Shortcuts library
answer: b
feedback: The compiler writes it while building.
```

```quiz
question: How does Siri know `OpenShortlistsIntent` exists **before 99 has ever been opened**?
a: The app registers it on launch
b: Siri downloads it from App Store
c: The compiler writes it into metadata
d: The user adds it in Shortcuts
answer: c
feedback: The compiler writes a description of every intent while building.
---
question: Besides `title`, which is the **only method** an `AppIntent` must implement?
a: `perform()`
b: `resolve()`
c: `handle()`
d: `confirm()`
answer: a
feedback: `perform()` does the action and returns a result.
```
````

#### Code in a question

A question, an option or the feedback can hold several lines and fenced code. Write `key: |` and
indent what follows by two spaces; the lines are markdown, so they can mix text, inline code and
fenced code blocks (highlighted like other code, without a title or copy button). Put four
backticks around the `quiz` block when a value holds a fence. A line like `a: text` stays a
one-line value, exactly as before.

`````markdown
````quiz
question: |
  The script runs `set -e`, then this line:

  ```sh
  grep -q token config.txt
  ```
  What happens when `config.txt` has no `token`?
a: |
  The script stops here:
  ```sh
  exit status 1
  ```
b: |
  The script goes on:
  ```sh
  exit status 0
  ```
answer: a
feedback: |
  `grep -q` returns 1 when nothing matches, and `set -e` stops on any failing command.
  Guard the line with `if`:

  ```sh
  if grep -q token config.txt; then echo found; fi
  ```
````
`````

### Steps and predict

Use four backticks around `steps` when a step holds a code block. A step starts with `- `; start
the first one with `predict:` for the "predict first" step. Indent what belongs to a step by two
spaces. `predict` hides its answer until the reader clicks.

`````markdown
````steps
- predict: **Predict first:** does it fail when you compile or only when Siri runs it?
- Typecheck the file:

  ```sh
  xcrun swiftc -typecheck 0001-open-shortlists.swift
  ```
- Check your prediction.
````

```predict
question: What does the compiler say about the missing title?
answer: The type does not conform to `AppIntent`.
```
`````

### Callout

Variants: `note` (grey), `warn` (ochre) and `win` (green). The body is markdown and may hold code
blocks (use four backticks around it then).

````markdown
```callout note
`openAppWhenRun = true` brings the app to the foreground first.
```
````

### Details

A collapsible block: `summary:` on the first line, then a markdown body that can hold code blocks
(use four backticks around it). It is closed until the reader clicks it or presses Enter on it; the
printed page shows it open.

`````markdown
````details
summary: Why does `ls $IPA` print two errors?

Bash splits the value at the space, so `ls` receives **two words**:

```sh
ls "/Volumes/workspace/99.co Dev.ipa"
```
````
`````

### Quote

A block quote: the text is markdown, and an optional `source:` line (text or a link) shows below it.

````markdown
```quote
Quoting tells bash to treat some characters as plain text instead of shell syntax.
source: [Bash manual](https://www.gnu.org/software/bash/manual/html_node/Quoting.html)
```
````

### Terms and compare

Pipe tables. The first row is the header. `terms` has exactly two columns. In `compare`, a cell can
start with `yes:` (green) or `no:` (grey); the first column names the row.

````markdown
```terms
| Member | Job |
| `static let title` | The name people see |
| `func perform()` | Does the action |
```

```compare
| | Intent only | Intent + App Shortcut |
| Siri phrase | no: None | yes: Works after install |
| Set up by | The user | yes: You, in code |
```
````

### Next

One `Label: text` row per line. The labels are yours (Read next, Keep, Then, Stuck?).

````markdown
```next
Read next: [Creating your first app intent](https://developer.apple.com/documentation/appintents/creating-your-first-app-intent)
Keep: [Anatomy of an intent](reference-anatomy.md)
Stuck?: Ask your teacher (Claude).
```
````

### Sources

Lists every `{cite}` link in the document once, wherever you put the block.

````markdown
```sources
```
````

### Gallery and diff-images

One `![caption](file)` line per image, GIF or video; each opens in the viewer.
`diff-images` takes exactly two images, usually the release candidate and the tip, and offers a
slider and a toggle between them in the viewer, with the same zoom, pan and Fit as an image.

````markdown
```gallery
![Dark theme at 390px](shots/dark-390.png)
![Light theme at 1440px](shots/light-1440.png)
```

```diff-images
![rc](shots/rc.png)
![tip](shots/tip.png)
```
````

### Evidence

One record per claim, separated by `---`. `status` is `done` (shown as proven), `fail`, `ask`,
`todo` or `blocked`. A record can add `proof` (a sentence), `output` (preformatted lines, indent
the continuation) and `image` (an image, GIF or video file).

````markdown
```evidence
claim: Long text wraps under the number
status: done
proof: Checked at 1440px and 390px.
image: shots/wrap-390.png
---
claim: The unit tests pass
status: done
output: 12 passing
  0 failing
---
claim: Dark theme keeps the contrast
status: fail
proof: The number is too faint.
```
````

### Options

One record per option, separated by `---`. `status` is `chosen` (green), `rejected` (grey) or
`open`; `reason` is required.

````markdown
```options
option: Vendor Pele 1.13.0
status: chosen
reason: Renders in plain Node and follows our colours.
---
option: Load Mermaid from a CDN
status: rejected
reason: Pages must work offline.
```
````

### Mermaid

````markdown
```mermaid
flowchart LR
  Source[Intent struct] --> Compiler[Compiler]
  Compiler --> Bundle[Description in the app bundle]
```
````

Drawn at build time as SVG in the page's colours. A syntax error stops the build at the line of
the diagram that failed. The header's full-screen button opens the diagram in an overlay that you can
zoom and pan.

## Kinds

Each kind has its own hero and helper rail. The blocks listed are the usual ones, not a limit.

| Kind | Hero shows | Helper rail shows | Usual blocks |
|---|---|---|---|
| `lesson` | Lesson number, minutes, the win, counts of ideas, steps and questions | Course links, example file, quiz colours | callout, code, terms, compare, steps, predict, quiz, next, mermaid |
| `reference` | Title and what it covers (the intro), counts | Lessons it serves | terms, code, compare, callout |
| `index` | Course, mission, lesson counts | Progress and last scores, read in the browser | none: the course map is built from the folder |
| `evidence` | PR, branch, verdict, claim counts | Build and devices | evidence, gallery, diff-images, code |
| `decision` | Status, date, the chosen option | Options count, links | options, compare, callout |
| `note` | Date, source, counts | Sources and files | callout, code, sources, steps |

An `index` is built from the frontmatter of the `lesson` and `reference` documents under its
folder: number, title, `status`, minutes and, in the browser, the last quiz score. Write only the
frontmatter and any intro sections; the course map is added first.

Every page also shows and copies the path of its source file.

### A minimal page of each kind

````markdown
---
kind: reference
id: app-intents-anatomy
title: Anatomy of an intent
course: App Intents
links:
  - "[Lesson 0001](lesson-0001.md)"
---

The members, the shortcut and the rules on one printable page.

## The members

```terms
| Member | Job |
| `static let title` | The name people see |
```
````

````markdown
---
kind: evidence
id: pr-42-wrap
title: Needs card wraps around its number
pr: https://github.com/example/plugins/pull/42
branch: feat/needs-card-wrap
verdict: pass
devices: [Chrome 140, Safari 26]
---

## Claims

```evidence
claim: Long text wraps under the number
status: done
```

## rc vs tip

```diff-images
![rc](rc.png)
![tip](tip.png)
```
````

````markdown
---
kind: decision
id: decision-pele
title: Render diagrams with Pele
status: accepted
date: 2026-11-13
---

## Options

```options
option: Vendor Pele
status: chosen
reason: Works offline.
---
option: Use a CDN
status: rejected
reason: Needs the network.
```
````

````markdown
---
kind: note
id: note-why-pele
title: Why Pele
date: 2026-11-13
source: Obsidian 1.15 changelog
files: [plugins/workspace-harness/core/diagram.mts]
---

## Findings

Pele renders ==Mermaid to SVG== without a DOM.[Pele](https://pele.run){cite}
````

## Where the page goes

Next to the nearest `.context/` above the source: `.context/visuals/<course or kind>/<name>.html`.
The folder is the course name, or the kind when there is no course, in lowercase with hyphens
(`course: Shell Scripting` → `visuals/shell-scripting/`). `<name>` is the source file's name without `.md`.
Without a `.context/` above it, the first folder above holding `.obsidian/` or `.git` gets one.
Originals sit in `<name>.assets/` next to the page and links to other documents are relative, so
the whole `visuals/` folder can move as long as each `.assets` folder goes with its page. Pages
can be deleted and rebuilt: `visualize.mts --all <folder>`.
