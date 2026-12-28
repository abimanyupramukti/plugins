# The learning page

One page per topic, which grows with each session. It is a `lesson` document for
`visuals:render`, with one figure per idea that the learner plays.

## Contents

- Files
- From an idea to a figure
- Only what was tried

## Files

```text
<pages folder>/learning/<topic>/<topic>.md      the lesson
<pages folder>/learning/<topic>/<scene>.js      one drawing per figure
<pages folder>/learning/<topic>.html            (built)
```

The pages folder is where the user keeps visual pages. In an Obsidian vault that
is `Visuals/` at the vault root. When there is none, use the project's
`.context/visuals/`. Set `kind: lesson`, `course: Learning` and `id: <topic>`, so
the page is built at the path above.

## From an idea to a figure

Each tried idea is one section with one `sim` block. The block's keys and the
drawing kit are in the `visuals` reference `documents/blocks-sim.md`.

| Part of the block | Comes from |
|---|---|
| `text` | What the learner already knew, and what to watch in the first mode |
| first mode | The case they already understand, so they can play it before guessing |
| `question` | What will happen in the next case. It must be answerable by watching |
| options | The right answer, the learner's own old belief when they had one, and one other likely mistake |
| other modes | The same drawing with one thing changed |
| `truth` | What they just saw, in one sentence |
| `explain` | Why it happened, and where the drawing is simpler than the real thing |

- Follow one marked part through every figure on the page.
- Two or three figures are enough for one page. Give a new session its own
  sections below the old ones.
- An idea with nothing to watch, such as a name or a rule, gets a `quiz` or a
  `predict` block instead of a figure.
- Write the header (`brief:`) as questions, because it is read before the first
  guess.

## Only what was tried

Anything in the file can be found, so an idea the learner hasn't answered in the
chat goes only into the last section, "One to take with you", as an open question
with no options, no answer and no figure. Word it so that it doesn't hint. Then
read every `explain` and drawing again against the open questions, because the
reason for one idea can give away the next.

Give an idea its figure once they have answered it in the chat and the right
answer has been settled there. A `wrong` idea whose answer was left open stays a
question. A picture shown after a first miss goes in the chat, not on the page.
