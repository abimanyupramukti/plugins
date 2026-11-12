---
name: visualize
description: >-
  Use when the user asks to see, visualize or review a plan as a page — "/visualize", "show me
  the plan", "visualize the automerge plan", "what's left on this plan?" — or after updating a
  plan's progress. Turns a plan in .context/plans/ into one HTML page with its outcome, what needs
  the user, steps with proof, open questions, what changes for the user and activity.
---

# Visualize a plan

One page per plan, always in the same look. You fill data; the template does the rest. Never write
HTML or CSS for the page and never edit `template.html` for one plan. The design rules are in
`references/design.md`.

## 1. Build the page

```bash
node "<this skill's directory>/scripts/visualize.mts" [plan file]
```

Run it from the project root. Without a file it takes the newest plan in `.context/plans/`. It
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
```

`Type: Suggestion` when the approach is not backed by evidence yet; `Plan` when it is (measured
here, official docs, benchmarks or other people's results). IDs are never renumbered.

## 3. Progress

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
- Set `done` only after you ran the step's `done-when` and it passed. Put what you saw in `result`
  and the command or output in `proof`. For `check: manual`, set `ask` and wait for the user's OK.
- If you believe a step is done but did not prove it, keep its status and set `claim: true`.
- `drift`: files changed on the branch that no step lists (compare `git diff --name-only` with the
  steps' `files`).
- `why`: a few words shown beside the step in the list.
- `flow` is optional: add it only when the plan has a decision with several outcomes.
- Update `updatedAt` on every write, then build the page again.
