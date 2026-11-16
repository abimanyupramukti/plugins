# Evidence

How every claim in a project is graded, in the knowledge base, a notebook, a
`DECISIONS.md` "Facts checked" line or a chat reply. One scale, so a claim reads
the same wherever it appears.

## Levels

Each claim has exactly one level. The level names the kind of evidence, never a
date or a count: dates live in the evidence rows, and the count is the number of
rows.

| Level | Means |
|---|---|
| `tested` | A check set up on purpose on the real thing, and its result checked. |
| `seen` | Observed without setting up a check: an accident, a side effect, the user noticing. |
| `read in code` | Read in source, a decompiled binary, a config or firmware file; not tried. |
| `read in docs` | Read in a manual, a vendor document, a forum post or someone else's repo; not tried. |
| `guess` | Inferred from other evidence. The evidence row names the basis (method `inferred`). |
| `disputed` | Rows disagree and no device test has settled it. |
| `disproved` | A device test showed the claim false. The entry stays, so nobody rediscovers it. |
| `superseded` | Replaced by narrower or reworded entries; links to their IDs. |

The level follows how the observation came about; the method says how it was
recorded. An accidental wipe with device output is `seen` with method `device`.

A claim with no basis at all is an opinion. It never becomes an entry.

## Methods

The `Method` column of an evidence row:

| Method | Row holds |
|---|---|
| `device` | The command or action, and its output or a photo. |
| `code` | File path and symbol or line. |
| `user` | What the user reports seeing; a photo when there is one. |
| `vendor doc`, `forum`, `repo` | URL or file, a short quote, and the date it was read. |
| `inferred` | The entries or facts the guess is drawn from. |

A user observation ("the split-screen button disappeared") is evidence. A user
preference ("the new launcher looks bad") is not: it goes into a decision's why, or
nowhere. Replace a judgment word ("safe", "useless", "best") with the observable
fact behind it ("no split screen with the new launcher").

Outside sources cap the level: a forum post alone stays at `read in docs`.

## Moving between levels

- A new row is added for every new check; rows are never edited or removed.
- A device test decides. A newer `device` row that contradicts older rows of any
  other method sets the level to `tested` or `disproved`.
- Any other contradiction (two device tests, or a weaker method against a stronger
  one) sets `disputed` until a device test settles it.
- A claim found to be broader or narrower becomes `superseded`, links to the new
  entries, and keeps its ID. IDs are never reused.

## Writing rules

- "never", "only", "always", "the only path", "must" and "decided" go only on a
  `tested` claim or on a decision the user made. Every other claim uses scoped
  words: "seen once with the stock launcher", "the code suggests".
- A negative result states when and how far it was checked: "the debug port
  offered nothing on 2026-11-14", not "debug port: nothing available".
- In chat, a stated fact cites its entry ID and level: "Quick update keeps
  /data (UP-5, read in code)". A fact with no entry yet is labelled `unrecorded`
  with how it was found.
- Steps are a numbered list, one action per line, with menu and button names in
  bold. Write a menu location in running text as a phrase ("**Quick update**
  in **Settings**, under **Upgrade**"), with no arrows.
- Each fact is written in one place; everything else links to it. Nothing that can
  be counted or derived from the doc is stored.

Before saving, re-read the new lines for absolute words on claims that are not
`tested`, and rewrite them.
