---
name: visualize
description: >-
  Use when the user asks to see, visualize or review a plan as a page — "/visualize", "show me
  the plan", "visualize the automerge plan", "what's left on this plan?" — or after updating a
  plan's progress, to check a plan's steps, or to sync a plan with its Linear or Jira board. Turns
  a plan in .context/plans/ into one HTML page with its outcome, what needs the user, steps with
  proof, open questions, what changes for the user and activity.
---

# Visualize a plan

One page per plan, always in the same look. You fill data; the template does the rest. Never write
HTML or CSS for the page and never edit `template.html` for one plan. The design rules are in
`references/design.md`.

## 1. Build the page

```bash
node "<this skill's directory>/scripts/visualize.mts" [plan file]
```

Run it from the project root. Without a file it takes the tracked plan (the one whose
`.progress.json` changed last), else the newest plan in `.context/plans/`. It
prints the path of the page, `.context/visuals/<plan name>.html`. Open it for the user
(`open <path>` on macOS) and say in one line what needs them, if anything.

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
node "<this skill's directory>/scripts/check.mts" [plan file]
```

It runs every step's command, sets `done` or `fail` with the output as proof, lists files changed
on the branch that no step lists (drift), adds activity and rebuilds the page. Without a file it
takes the plan whose `.progress.json` changed last.

The harness also runs it on its own when you finish a turn (the `Stop` hook), but only when the
code or the plan changed since the last check. It stops you once and tells you why when a step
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
  for the rest: for `check: manual`, set `ask` and wait for the user's OK.
- If you believe a step is done but did not prove it, keep its status and set `claim: true`.
- `why`: a few words shown beside the step in the list.
- `flow` is optional: add it only when the plan has a decision with several outcomes.
- Update `updatedAt` on every write, then build the page again.
- Create the `.progress.json` (even just `{}`) when you start working on a plan: that is what makes
  it the tracked plan for the checks.

## 5. Board

If `.context/tracking.json` says `linear` or `jira`, mirror progress to the board as described in
`references/tracking.md`. With no file, or `local`, the progress file is the only record.
