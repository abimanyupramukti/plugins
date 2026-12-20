# Lesson blocks: code, quiz, steps, next

Blocks for teaching: code with colours, quizzes, step-by-step and predict-the-output, and
what to read next.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Contents

- Code
- Quiz
- Steps and predict
- Next

## Code

````markdown
```swift title="OpenShortlistsIntent.swift" mark=2-3
struct OpenShortlistsIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Shortlists"
}
```
````

Coloured languages: `swift`, `objc` (also `m`, `mm`, `objective-c`), `sh`, `bash`, `zsh`, `json`,
`ts`, `js`, `diff`. Any other language gets a generic colouring of strings, numbers, comments,
common keywords and calls; `text`,
`txt`, `plain`, `output`, `console`, `log` and a fence with no language stay plain.
`title="…"` and `mark=3-5,8` (lines to highlight) go on the first line; both are optional. Every
block has a copy button. Shell blocks wrap their lines.

## Quiz

Put a lesson's quiz in a section titled `## Questions`. A warm-up quiz keeps its own section title.

A document may hold any number of `quiz` blocks (say, a one-question warm-up and the final check)
sharing one score: the left list shows the total count (on the last quiz's section), questions are
numbered across the page, and the score line and Retake button appear once, after the last quiz.

Questions are separated by `---`. Each has `question`, options `a:` to `d:` (two or more),
`answer` (the letter) and `feedback`. The first question of a block may start with `title:`, shown as
the block's header (for example `title: Warm-up · from lesson 0002`). Keep the options the same
length: the build warns when their word counts differ.

The browser saves each pick as it happens; a reload restores answers, right and wrong marks,
feedback and the running score. Picks are saved under `quiz-answers:<id>`, keyed by
block and question (`q1.2` is the second question of the first quiz block): adding questions to
one block never moves another block's picks, but inserting or reordering whole blocks shifts the
block numbers. A page with one quiz block also accepts the old keys (`0`, `1`, …). Picks that no
longer match the quiz are ignored. A finished attempt enters the score history once. The Retake
button in the score footer clears the saved picks of every quiz and reopens every question; the
history stays, so the last finished score still shows, and an unfinished retake adds nothing.

Some viewers cannot save: T3 Code's in-app browser serves a page with `content-security-policy:
sandbox allow-scripts …` and no `allow-same-origin`, so `localStorage` throws and picks and scores
vanish on reload. The page checks once by writing and reading back a probe key. On failure it
shows an ochre Warning callout above the first quiz block, the tag on its own line above the text:
saving is blocked here, so answers and scores are lost on reload. Under the text, a read-only field
holds the page's own `file://` URL (written at build time); clicking selects the whole path, to
paste into a normal browser's address bar, where the page saves. There is no "open in browser" link:
Chromium and T3's preview both refuse to open a `file://` URL from a sandboxed page.
When saving works, nothing is shown.

A finished quiz shows a **Copy result** button next to Retake. It copies plain text to paste to a
teacher in chat, whether or not saving works:

```text
Running in the app or in the background (app-intents-0002)
Score: 5/6 · 2026-11-13
1. ✓ right: Before the user opens the app, can Siri run it?
2. ✗ wrong: What does an iOS 26 phone read from openAppWhenRun?
```

The button tries the clipboard API, then a hidden field with `document.execCommand("copy")`. If
both are blocked, the result is shown selected in a field under the footer and the button says
"Selected, press ⌘C". Print hides the warning, the buttons and the field. At 700px or less the
footer stacks the score line above its buttons and the path wraps.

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

### Code in a question

A question, an option or the feedback can hold several lines and fenced code. Write `key: |` and
indent the following lines by two spaces; they are markdown and can mix text, inline code and
fenced code (highlighted like other code, without a title or copy button). Put four
backticks around the `quiz` block when a value holds a fence. A line like `a: text` stays a
one-line value.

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

## Steps and predict

When the reader can try the lesson, put the exercise in one `steps` block in a `## Steps` section.
A lesson that can't be tried, such as a concept or a history, leaves the section out; never invent
steps to fill it.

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

## Next

One `Label: text` row per line. The labels are yours (Read next, Keep, Then, Stuck?). Start the text
with `prompt:` when the row is something to ask an agent: it gets a brain icon that copies
the lesson's title and file path, then the text. Write the real question or task, never "Ask your
teacher".

````markdown
```next
Read next: [Creating your first app intent](https://developer.apple.com/documentation/appintents/creating-your-first-app-intent)
Keep: [Anatomy of an intent](reference-anatomy.md)
Then: prompt: Compare App Intents with Android AppFunctions in one table.
Stuck?: prompt: Why does Siri know this intent before the app was ever opened?
```
````
