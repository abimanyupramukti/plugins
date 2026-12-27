# Brief template

Copy, fill every `<…>`, and delete sections that don't apply.

```markdown
# Brief: <what is being built> (<decision IDs>)

You are working on **<project>**, <one sentence: what it is, stack, who uses it>.
Work **only** in `<worktree path>` on branch `<branch>` (cut from
`<base branch>`), start commit `<commit>`. <Dependencies are installed.>
<Other agents are editing other files in this worktree at the same time.>

Project context lives outside the worktree, in `<main checkout>/.context/`:
read `DECISIONS.md` there (rows <IDs>). <For research: `NOTEBOOK.md` questions
<Q IDs>, and the knowledge entries <IDs>.>

Model: <model>, <tier> tier, because <reason>.
Invariants: <behaviour, files, interfaces that must stay the same>
Timebox: <limit, or none>

## Read first
- <files and why each matters>
- <project rules file: CLAUDE.md / AGENTS.md>

## Known environment
- <what an agent would otherwise lose time finding out: ports in use, tools that are missing or restricted, slow steps and how long they take, checks that already fail on the base>

## Hard rules
- <project layer: rules from CLAUDE.md, memories, decisions>
- <task layer: branch/worktree only, files not to touch>
- Edit only these files: <this task's files>
- <data: fake/public only? which sample files may be used, which may never be opened>
- Every changed line traces to an item below; a style or behaviour change applies only to what its item names.
- Report anything else worth changing instead of changing it. Remove only what your own change left unused.
- If an item turns out unclear, stop that item, report the readings, and carry on with the others.

## 1. <First change>
<What and why. Name the components, functions or screens. State the expected behaviour, not the code.>
Done when: <a check that can pass or fail>

## 2. <Next change>
…

## Test cases
- Interface under test: `<exact types and function signatures>`
- <input> → <expected result>
- <For the agent writing the tests: turn these into unit and rule tests, no UI, e2e or snapshot tests.>
- <For agents writing the feature: another agent writes the tests; don't edit them.>

## Checking your work
- `<lint or syntax command, limited to this task's files>` passes.
- Don't build, run tests, start the app or use a simulator. The main session does
  that when this wave is finished, and sends you any failure in your files.
  <For the debugging agent, replace this with the build and test commands.>

## Finishing
- Leave your changes uncommitted. Do not push, merge, rebase or deploy.
- Report: files changed, what you could not check, the assumptions you made, and
  every departure from this brief.
```
