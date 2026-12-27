# Records

How a session is saved in the learner's concept notes, one note per concept.
Their notes folder can have its own guide. Read that first: it wins wherever it
differs from this file.

## The notes folder

The user's own instructions name it, often as a knowledge map. When none is
named, start teaching anyway, and ask at saving time whether they have a folder
or want a new one. Copy the folder's template for a new note when it has one.
Otherwise write:

```markdown
---
concept: "shader"
topic: Graphics
status: new
created: 2026-12-28
last_reviewed: 2026-12-28
---
## In one line

{The idea in one sentence.}

## Evidence

- 2026-12-28 (reasoned): {what they said}
```

## Evidence line

One line per idea and session, added at the end of `## Evidence`. Add a second
line only for a separate point under the same concept:

```text
- 2026-12-28 (reasoned): Said the view isn't redrawn while it moves, because its picture doesn't change.
- 2026-12-28 (shifted): Believed one call draws every pixel. Now says one call per pixel.
```

- The label is one of `knew`, `reasoned`, `learned`, `shifted` or `wrong`
  (`questioning.md` §Pace). The script reads it, so keep the format exact.
- Write what the learner said, so they can disagree with the label.
- `shifted` saves the old belief first, then the new one. The next check asks
  about exactly that point. How the follow-up case went belongs in the same line.
- `wrong` says what was missing.
- Never edit an older line, and never add one for something that wasn't answered.

## Status

A script works out the status and the next check from the evidence lines, so
don't set either by hand:

| Status | Rule | Next check |
|---|---|---|
| `new` | No `knew`, `reasoned` or `shifted` answer yet | 1 day after it was taught |
| `shaky` | Right on one day only, or the last day wasn't right | 7 days after a right day, otherwise 1 day |
| `known` | Right (`knew` or `reasoned`) on two different days, and the last day was right | 30 days, then every 90 |

A day is right only when every labelled line on it is right. A note with no
labelled line keeps the status it has. An old `known` note counts as right on one
earlier day, and `update` adds a line that says so.

```bash
node "<plugin>/scripts/concepts.mts" update "<note.md>"
```

It writes `status` and `last_reviewed`, and prints the next check.

## Before writing

Show every line you will add, with the note it goes in, and ask once whether to
save them. Wait for the yes. Then add the lines, run `update` on each note, and
tell the user the new status and next check. Without a yes, write nothing.
