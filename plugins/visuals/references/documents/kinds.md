# Document kinds

What each `kind:` shows, with a minimal page of each.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Contents

- Kinds
- A minimal page of each kind

## Kinds

Every kind has the same header: title and a summary with a label, three points (`brief:`), then its own facts. The blocks listed are the usual ones, not a limit.

| Kind | Header shows | Helper rail shows | Usual blocks |
|---|---|---|---|
| `lesson` | Lesson number, goals, abstract; points: `brief`, else the ideas; facts: time, last quiz score (jumps to the quiz) | Course links, example file, quiz colours | explain, sim, callout, code, terms, compare, steps, predict, quiz, next, mermaid |
| `reference` | "Scope:" (the intro); no facts | Lessons it serves | explain, terms, code, compare, callout |
| `index` | Course, "Goals:" (the mission); facts: lessons ready with a bar, total time | Progress and last scores, read in the browser | explain in an intro section; the course map is built from the folder |
| `evidence` | "Claim:" (the intro); facts: verdict, claims proven with a bar, PR, branch | Build and devices | evidence, gallery, diff-images, code, explain |
| `decision` | "Context:" (the intro); facts: status, chosen option, date | Options count, links | explain, options, compare, callout |
| `note` | "Summary:" (the intro); facts: source, date, reading time | Sources and files | explain, callout, code, sources, steps |

The points give the whole document in short, so write them last. Suggested labels:

| Kind | Labels for `brief:` |
|---|---|
| `lesson` | none: use `ideas`, or The question, The insight, What changes |
| `reference` | What it covers, When to use it, Watch out |
| `index` | Start here, The path, Where it ends |
| `evidence` | What changed, How it was checked, What is left |
| `decision` | The problem, The choice, The cost |
| `note` | The question, The answer, The catch |

An `index` is built from the frontmatter of the `lesson` and `reference` documents under its
folder: number, title, `status`, minutes and, in the browser, the last quiz score. Write only the
frontmatter and any intro sections; the course map is added first. Give the course its pixel icon
there too: the user's `icon.png` beside it, or an `icon:` grid you draw ([icon.md](icon.md)).

Every page also shows and copies the path of its source file.

## A minimal page of each kind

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
files: [plugins/visuals/core/diagram.mts]
---

## Findings

Pele renders ==Mermaid to SVG== without a DOM.[Pele](https://pele.run){cite}
````
