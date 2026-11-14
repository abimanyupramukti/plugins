# Brief template

Copy, fill every `<…>`, and delete sections that don't apply.

```markdown
# Brief: <what is being built> (<decision IDs>)

You are working on **<project>**, <one sentence: what it is, stack, who uses it>.
Work **only** in `<worktree path>` on branch `<branch>`, branched from
`<base branch>` at `<commit>`. <Dependencies are installed.> Run
`<test command>` and `<typecheck/lint command>` first and note the baseline.

Project context lives outside the worktree, in `<main checkout>/.context/`:
read `DECISIONS.md` there (rows <IDs>). <For research: `NOTEBOOK.md` questions
<Q IDs>, and the knowledge entries <IDs>.>

Model: <model>, <tier> tier, because <reason>.

## Read first
- <files and why each matters>
- <project rules file: CLAUDE.md / AGENTS.md>

## Hard rules
- <project layer: rules from CLAUDE.md, memories, decisions>
- <task layer: branch/worktree only, throwaway port and data folder, files not to touch>
- <data: fake/public only? which sample files may be used, which may never be opened>
- <push / merge / deploy: not allowed unless stated>
- Every changed line traces to an item below; a style or behaviour change applies only to what its item names.
- Build the least code that meets this brief, with no unrequested features, options or single-use abstractions.
- Report anything else worth changing instead of changing it. Remove only what your own change left unused.
- If an item turns out unclear, stop that item, report the readings, and carry on with the others.

## 1. <First change>
<What and why. Name the components, functions or screens. State the expected behaviour, not the code.>
Done when: <a check that can pass or fail>

## 2. <Next change>
…

## Tests
- <what the tests must prove; unit and rule tests only, no UI, e2e or snapshot tests>

## Checking your work
- `<test command>` and `<typecheck/lint command>` pass.
- Screenshots at <sizes>, review size (`deviceScaleFactor: 1` / downscaled to 1×),
  saved to `<main checkout>/.context/shots/<screen>/`. Capture: <states>.
  Include a side-by-side sheet of every element that shows the same state.
- View at most <6> images yourself.

## Finishing
- Small Conventional Commits on `<branch>`, each ending with `<trailer>`.
- Do not push, merge, rebase or deploy.
- Report: commits, test counts before → after, the screenshot folder, what you
  could not check, the assumptions you made, and every departure from this brief.
```
