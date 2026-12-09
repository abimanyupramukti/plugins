---
name: render
description: >-
  Turns a plan or a markdown document into one page from a fixed template. A
  plan page shows its outcome, what needs the user, steps with proof, open
  questions and activity; a document page renders lessons with quizzes,
  reference sheets, course maps, PR evidence, decision records and notes. Use
  for "/visualize", "show me the plan", "what's left on this plan?", "make a
  lesson page", "I'm new to this, help me learn it", "show the PR evidence",
  after updating a plan's progress, to
  check its steps or sync it with the team's issue tracker, or when any other
  visual output should share the same look.
---

# Render a plan or a document

One page per plan or document, always in the same look. You fill data; the template does the rest.
Never write HTML or CSS for the page and never edit the files in `../../template/` for one page.
The design rules are in `../../references/design.md` §Look. A plan follows sections 1 to 5. Any
other document follows section 6. Any other HTML you make follows section 7.

## 1. Build the page

```bash
node "<this skill's directory>/../../scripts/render.mts" [plan file]
```

Run it from the project root. A file with `kind:` in its frontmatter is a document (section 6);
any other file is a plan. Without a file it takes the tracked plan (the one whose
`.progress.json` changed last), else the newest plan in `.context/plans/`. It
prints the path of the page, `.context/visuals/<plan name>.html`. Show it to the user with the
preview tool when the agent has one (`html_preview` in T3 Code); otherwise open it (`open <path>`
on macOS) or give the path. Say in one line what needs them, if anything.

## 2. The plan file

The page reads these sections. A plan without them still opens, shown as written.

```
# <title>
Outcome: <one line: the result for the user, not how it is built>
Type: <Plan|Suggestion>

## Changes for you
- <new|same|watch|stops>: <behaviour the user will notice>

## Open
- Q<n> <needs-answer|assumed>: <question or assumption> → default: <what happens if unanswered>

## Steps
- S<n> <short title>
  files: <comma-separated paths, or none>
  done-when: <a check that proves the step is done>
  check: <auto|manual>
  run: <the exact shell command that proves it, only for check: auto>
```

`Type: Suggestion` when the approach is not backed by evidence yet; `Plan` when it is (measured
here, official docs, benchmarks or other people's results). IDs are never renumbered.

Give every `check: auto` step a `run:` command that exits 0 only when `done-when` holds, for
example `grep -q '"version": "0.6.0"' plugins/a/plugin.json`. Without `run:`, a `done-when`
holding exactly one command in backticks is used. Steps without a command are never checked
automatically, so prefer `manual` over an `auto` step you can't express as a command. The
commands run from the project root as part of the approved plan, so write only commands that
read and test: no installs, deletes, pushes or network writes. At the end of a turn the harness
runs only commands built from read-only programs (`grep`, `test`, `cat`, `diff`, `jq`, `find`
without `-exec` or `-delete`, read-only `git` subcommands, `node --test`, `npm test`,
`claude plugin validate`), joined by `&&`, `||` or `|`, with no `;`, redirects, `$` or
backticks. Other commands run only when you call `check.mts`.

## 3. Checks

```bash
node "<this skill's directory>/../../scripts/check.mts" [plan file]
```

It runs every step's command, sets `done` or `fail` with the output as proof, lists files changed
on the branch that no step lists (drift), adds activity and rebuilds the page. Without a file it
takes the plan whose `.progress.json` changed last. A slow run can outlast a foreground shell, so
run it as a background command when the agent has one and continue on its completion notice;
otherwise run it in the foreground with the longest timeout.

The plugin's `Stop` hook also runs it on its own when you finish a turn, but only for a plan
this session wrote (its `.md` or `.progress.json`) or checked, and only when the code or the
plan changed since the last check. A plan another session left in the same checkout stays quiet. It stops you once and tells you why when a step
marked done fails its check, when new drift appears, or when a board needs syncing. Fix it or say
why, then finish.

## 4. Progress

Progress lives next to the plan, never in it: `<plan name>.progress.json`.

```json
{
  "updatedAt": "2026-11-13T00:30:00Z",
  "steps": {
    "S1": { "status": "done", "result": "validate passed", "why": "validate passed" },
    "S2": { "status": "fail", "result": "`.codex-plugin/plugin.json` still says 0.5.0" },
    "S3": { "status": "ask", "result": "README row added" },
    "S4": { "result": "Said it passed, no run found", "claim": true }
  },
  "drift": ["plugins/git-workflow/skills/pull-request/SKILL.md"],
  "activity": [{ "at": "14:58", "status": "fail", "text": "Step 2 check failed" }],
  "flow": { "title": "How a merge is decided", "root": "PR merge state", "note": "checked after each push",
    "branches": [{ "status": "done", "when": "Clean", "then": "Merge now" }] }
}
```

- `status`: `done`, `fail`, `ask` (waiting for the user), `todo`, `blocked`. Missing means `todo`.
- `check.mts` sets `done` or `fail` for steps with a command, and finds drift. You write progress
  for the rest: for `check: manual`, set `ask` and wait for the user's OK. Ask with the question
  tool when the agent has one (AskUserQuestion in Claude Code): the step's `done-when` as the
  question, options Approve / Not yet; otherwise ask in one short message and wait. Set `done`
  only on a yes.
- If you believe a step is done but did not prove it, keep its status and set `claim: true`.
- `why`: a few words shown beside the step in the list.
- `flow` is optional: add it only when the plan has a decision with several outcomes.
- Update `updatedAt` on every write, then build the page again.
- Create the `.progress.json` (even just `{}`) when you start working on a plan: that is what makes
  it the tracked plan for the checks.

## 5. Board

If `.context/tracking.json` names a tracker, mirror progress to its board as described in
`../../references/tracking.md` §Shape. With no file, or `local`, the progress file is the only record.

## 6. Documents

A markdown file with `kind:` in its frontmatter becomes a page in the same look. Write the file
from `../../references/documents/index.md`: it lists the layout topics and every block with the
file and section that shows its syntax and an example; read only those. You write markdown and
`key: value` blocks only; the template draws code colours, quizzes, image viewers, comparison
sliders and diagrams.

| Kind | Use it for |
|---|---|
| `lesson` | One lesson: win, ideas, code, a try-it exercise and a quiz |
| `reference` | A quick-lookup sheet that compresses lessons; prints well |
| `index` | A course map, built from the frontmatter of the lessons and reference sheets next to it |
| `evidence` | PR evidence: claims with proof, screenshots, rc vs tip comparisons |
| `decision` | A decision record: options with reasons, one chosen |
| `note` | Research or handoff notes with sources and files |

```bash
node "<this skill's directory>/../../scripts/render.mts" <document.md>
node "<this skill's directory>/../../scripts/render.mts" --all <folder>
```

- The page goes to the nearest `.context/visuals/` above the file, created when missing. Without
  a `.context/` above it, the nearest folder holding `.obsidian/` or `.git` gets one. Documents
  land in `visuals/<course or kind>/<name>.html`. `--all` builds every document under a folder
  and lists the ones that fail.
- A bad block stops the build and names its line. Fix the markdown and build again; never patch
  the page.
- Warnings do not stop the build: quiz options with different word counts hint at the answer,
  and inlined thumbnails over 1.5 MB mean fewer or smaller images. A missing thumbnail tool
  (not macOS) falls back to inlining the original, with a warning.
- Pages inline thumbnails; the originals sit in `<name>.assets/` next to each page. Links to other
  `.md` documents point at their built pages, so the `visuals/` folder keeps working when it
  moves with its `.assets` folders. Pages are regenerable: rebuild with `--all`.
- Show the page with the preview tool when the agent has one (`html_preview` in T3 Code);
  otherwise `open <path>` on macOS, or give the path. A `lesson` with a quiz always opens in the
  system browser (`open <path>`), where picks are saved. Say what is in it in one line.

**When the format has a gap.** If a document needs something no block can express, don't write
HTML, CSS or a template change for that page. Use the closest block so the page still builds, and
tell the user "needs a <name> composite", with the content it affected and where. Adding the
composite is a separate plugin change the user approves, following `../../references/extending.md`
§Files to touch, in order.

## 7. Other HTML output

When you make any other HTML for the user (an Artifact, a preview page, a chart), give it the
same look: inline `../../assets/tokens.css`, then `../../assets/components.css`, in its `<style>`,
and build it from the components in `../../references/components.md` (cells, rows, tags,
buttons, labels, dots, status icons) by copying their markup. Write CSS only for layout (grid,
flex, widths, gaps with `--s1`…`--s7`), never for colour, type, borders or radius; when no
component fits, use the tokens (`--bg`, `--panel`, `--ink`, `--frame`, the status colours,
`--t-body`…) instead of choosing new colours, fonts or spacing. Follow `../../references/design.md`
§Colour means one thing. Light and dark come with the tokens: they follow the system, and
`data-theme` on `<html>` overrides it.
