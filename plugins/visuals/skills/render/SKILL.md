---
name: render
description: >-
  Turns a plan or a markdown document into one page from a fixed template: a
  plan page shows its outcome, what needs the user, why and how it works, steps
  with proof and activity; a document page renders lessons with quizzes and
  animated explainers that open part by part, reference sheets, course maps, PR
  evidence, decision records and notes. Use for "/visualize", "show me the
  plan", "what's left on this plan?", "make a lesson page", "explain how this
  works, visually", "show the PR evidence", after updating a plan's progress, to
  check a plan's steps or sync it with the team's issue tracker, or when any
  other visual output should share the same look. Learning a topic by questions
  goes to learning:teach.
---

# Render a plan or a document

One page per plan or document, always in the same look. You fill data and the template renders it,
so never write HTML or CSS for a page or edit `../../template/` files for one page.
Design rules: `../../references/design.md` §Look. In this file, a plan follows sections 1 to 5, any
other document section 6, and any other HTML you make section 7.

## 1. Build the page

```bash
node "<this skill's directory>/../../scripts/render.mts" [plan file]
```

Run it from the project root. A file with `kind:` in its frontmatter is a document (section 6);
any other file is a plan. Without a file argument it takes the *tracked plan* (the one whose
`.progress.json` changed last), else the newest in `.context/plans/`. It prints the page path
(for a plan, `.context/visuals/<plan name>.html`). Show the page to the user, and say in one line
what needs them, if anything.

## 2. The plan file

The page shows these sections in this order, with Open moved to the top under "Needs you". Any
other `##` section keeps its name and comes after Steps. Only the title is required.

```
# <title>
Outcome: <one line: the result for the user, not how it is built>
Problem: <what goes wrong today, in one short sentence>
Idea: <how the plan fixes it, in one short sentence>
Result: <what the user gets, and what it costs, in one short sentence>
Type: <Plan|Suggestion>
Emoji: <one emoji that fits the topic>

## Why
<the problem and what it costs the user today>

## How it works
<an explain block when it applies (below), then a short text>

## Decisions
<each choice with the option it beat>

## Changes for you
- <new|same|watch|stops>: <behaviour the user will notice>

## Open
- Q<n> <needs-answer|assumed>: <question or assumption> → default: <what happens if unanswered>

## Steps
### <phase name, only when the steps fall into groups>
- S<n> <short title>
  files: <comma-separated paths, or none>
  done-when: <a check that proves the step is done>
  check: <auto|manual>
  run: <the exact shell command that proves it, only for check: auto>
```

Use `Type: Suggestion` while the approach has no evidence, and `Plan` once it has some (measured
here, official docs, benchmarks or other people's results). Never renumber IDs.

Why, How it works, Decisions and your own sections accept every document block (section 6). Open How
it works with an `explain` block (`../../references/documents/blocks-explain.md`) when the plan
adds or changes a design, flow or concept; a rename or a version bump gets none. Leave out a
section with nothing to say.

A section with a broken block is shown as raw text, with a warning naming the line. Changes, Open
and Steps show only the line formats above, and a warning names each line left out. Fix either in
the plan and rebuild.

Give every `check: auto` step a `run:` command that exits 0 only when `done-when` holds, for
example `grep -q '"version": "0.6.0"' plugins/a/plugin.json`. Without `run:`, a `done-when`
holding exactly one backticked command supplies it. A step without a command is never checked
automatically, so use `check: manual` when no command fits. Commands run from the project root as
part of the approved plan, so write only read-and-test commands: no installs, deletes, pushes or
network writes. The `Stop` hook (section 3) runs only commands on its read-only allowlist: programs
such as `grep`, `test`, `cat`, `diff`, `jq`, `find` without `-exec` or `-delete`, read-only `git`
subcommands, `node --test`, `npm test` and `claude plugin validate`, joined by `&&`, `||` or `|`,
with no `;`, lone `&`, parentheses, redirects, `$` or backticks. Other commands run only when you
call `check.mts`.

Problem, Idea and Result fill the page header: reading only those three must be enough to
understand the plan.

## 3. Checks

```bash
node "<this skill's directory>/../../scripts/check.mts" [plan file]
```

It runs every step's command, sets `done` or `fail` with the output as proof, lists *drift*
(changed files that no step lists, committed on the branch or not), adds activity and rebuilds the
page. Without a file argument it takes the tracked plan.

The plugin's `Stop` hook runs the same checks when you finish a turn, on the tracked plan only,
and only when the code or the plan changed since the last check. It skips the plan unless this
session wrote its `.md` or `.progress.json`, or ran `check.mts` or `render.mts`, so a plan another
session left in the same checkout is left alone. It blocks the stop once, with the reason, when a
done or claimed step fails its check, a check runs out of time, new drift appears, or a board needs
syncing. Fix it or say why, then finish.

## 4. Progress

Progress lives beside the plan in `<plan name>.progress.json`, never in it.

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

- `status`: `done`, `fail`, `ask` (waiting for the user), `todo` or `blocked`. Missing means `todo`.
- `check.mts` sets `done` or `fail` for steps with a command, and finds drift. You write progress
  for the rest: for `check: manual`, set `ask` and wait for the user's OK, asking with the step's
  `done-when` as the question and options Approve / Not yet. Set `done` only on a yes.
- The buttons under "Needs you" copy a message starting `About the plan`, with one line per step ID,
  question or file. When the user pastes it, act on each line: `is approved` is the yes for that step,
  and an answered question moves from `## Open` to `## Decisions`.
- A step you believe done but did not prove keeps its status and gets `claim: true`.
- `why`: a few words shown beside the step in the list.
- `flow`: optional; add it only when the plan has a decision with several outcomes.
- Update `updatedAt` on every write, then rebuild the page.
- Create the `.progress.json` (even just `{}`) when you start working on a plan: that makes it
  the tracked plan for the checks.

## 5. Board

If `.context/tracking.json` names a tracker, mirror progress to its board as described in
`../../references/tracking.md` §Shape, §Status and §Who decides. With no file, or `local`, the
progress file is the only record.

## 6. Documents

A markdown file with `kind:` in its frontmatter becomes a page in the same look. You write only
markdown and `key: value` blocks; the template draws syntax highlighting, quizzes, image viewers,
comparison sliders and diagrams. Start from `../../references/documents/index.md`, the index of
layout topics and blocks, and read only the files and sections it points you to for what you need.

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
  a `.context/` above it, the nearest folder holding `.obsidian/` or `.git` gets one. In an
  Obsidian vault (that folder holds `.obsidian/`), pages go to a visible `Visuals/` at the vault
  root instead, since Obsidian hides dot-folders. Documents land in
  `<visuals folder>/<course or kind>/<name>.html`. `--all` builds every document under a folder
  and lists the failures.
- When you write a course's `index.md`, give it a pixel icon per
  `../../references/documents/icon.md`: the user's image saved as `icon.png` beside it, or an
  original `icon:` grid you draw by that file's rules. Show the user a drawn one before keeping it.
- Give every document a `brief:`: the whole document in three labelled points, so the header alone
  tells the reader what it says (`../../references/documents/kinds.md` §Kinds).
- Give every document an `emoji:` that fits its topic, not its kind.
- Use precise terms and verbs, and define each term as `[term]{plain-words meaning}`, shown on
  hover, at its first use in a section (`../../references/documents/layout.md` §Inline text).
- When a document of any kind introduces how something new works, open with an `explain` block
  that shows the topic's real shape, following `../../references/documents/blocks-explain.md`,
  including its §Rules for a good scene.
- When an idea in a lesson is about something happening, let the reader guess and then watch it in a
  `sim` block, following `../../references/documents/blocks-sim.md`. It is the only block with a
  drawing file of its own; write that file with the kit, then play every mode yourself.
- Give a lesson the reader can try a `## Steps` section with a `steps` block; otherwise leave the
  section out.
- A bad block stops the build and names its line. Fix the markdown and rebuild; never patch the
  page.
- Warnings do not stop the build. Quiz options of different word counts hint at the answer, and
  inlined thumbnails over 1.5 MB call for fewer or smaller images.
- Originals sit in `<name>.assets/` beside each page; when you move a page, move that folder with
  it (`../../references/documents/layout.md` §Images, GIFs and videos). Rebuild pages with `--all`.
- Show the page to the user, saying in one line what is in it. A `lesson` with a quiz always opens
  in the system browser (`open <path>`), where picks are saved.

**When the format has a gap.** If no block can express something a document needs, don't write
HTML, CSS or a template change for that page. Use the closest block so the page still builds, and
tell the user "needs a <name> composite" (a new block type), with the affected content and where.
Adding the composite is a separate plugin change the user approves, following
`../../references/extending.md` §Design first, then §Files to touch, in order.

## 7. Other HTML output

Any other HTML you make for the user (an Artifact, a preview page, a chart) gets the same look:
inline `../../assets/tokens.css`, then `../../assets/components.css`, in its `<style>`, and build
it by copying component markup from `../../references/components.md`. Write CSS only for layout
(grid, flex, widths, gaps with `--s1`…`--s7`), never for colour, type, borders or radius; when no component fits, use the tokens
(`--bg`, `--panel`, `--ink`, `--frame`, the status colours, `--t-body`…) instead of new colours,
fonts or spacing. Follow `../../references/design.md` §Colour means one thing. Light and dark
come with the tokens: they follow the system, and `data-theme` on `<html>` overrides it.
