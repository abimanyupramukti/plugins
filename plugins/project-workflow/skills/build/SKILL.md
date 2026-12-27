---
name: build
description: >-
  One flow for building a feature, screen or project with the user: decide
  (grilling, recorded in .context/DECISIONS.md), brief a coding agent of any
  provider, build UI from the design system, and review before merging,
  starting at whichever phase the request is in. Use for "let's build X",
  "grill me on this", "change decision N", "brief an agent", "review what the
  agent did", feedback on something built or shown, when an agent reports
  back, or before a UI change is shown. To find out what is possible first,
  use project-workflow:explore.
---

# Build a feature

Settle the choices, record them once, brief an agent, and review its result
before the user sees it. Each phase's detail is in `references/`; read it on
entering that phase, not before.

Project working files live in the git-ignored `.context/` folder. Read
`references/context-layout.md` (layout, image sizes, the latest-only rule)
before writing any file there.

## Find the phase

| The request is… | Start at |
|---|---|
| finding out what something can do: no settled plan, "can it", "we don't know" | `project-workflow:explore` |
| a new idea, feature or screen; choices not settled | 1. Decide |
| "change decision N", "we're no longer doing X" | 1. Decide (a change only) |
| decisions settled, work to hand off | 2. Brief |
| feedback on something built or shown | 2. Brief (one round), or 3. Build for a small change |
| building it yourself in this session | 3. Build |
| an agent reported back, or a UI change is about to be shown | 4. Review |

Phases run in order from there. Skip a phase only when its output already
exists, for example decisions already recorded. A small change to a few files
with nothing left to decide goes straight to Build, in this session.

Re-check this table on every user message: the skill loads once, but the flow
applies to the fortieth message too.

## 1. Decide

Interview the user until the choices are settled, then record them.
Read `references/decisions.md`. In short:

- Run the interview with a grilling skill when one is installed (otherwise
  in rounds, each question with a recommended answer).
- Grade each fact you look up by `../explore/references/evidence.md` and
  cite knowledge IDs when a knowledge base exists.
- `.context/DECISIONS.md` holds current decisions only (stable IDs, one-row
  edits). `.context/decision-log.md` is the append-only history.
- When a sibling thread builds the same feature on another platform, keep
  *feature parity* (the same behaviour on both): send each decision change to
  that thread, and report a difference as a gap to close, not as an option.

## 2. Brief

Hand the build to an agent. Read `references/agent-brief.md` and
`references/brief-template.md`. In short:

- Pick a tier (fast / standard / strong). Models the project's rules name (any
  provider) and their bans win. Tell the user the runner, model and reason
  before launching.
- Use a worktree only for code that runs: the one this goal already has, or a
  new one in `.context/worktrees/<branch>`.
  Point the agent at the **main checkout's** `.context/` by absolute path.
- Work too big for one agent is split into atomic tasks, grouped into waves,
  with the test cases written before launch. A small round you do yourself.
- Launch the agents in the background, so the user can add to the round while
  they work. Agents write code; you build, test and commit.
- Hard rules come from the project (CLAUDE.md, memories, decisions) and the
  task. If push, merge, deploy or real data is not covered, ask the user
  (allowed or not allowed), and wait.
- Save the plan to `.context/plans/YYYY-MM-DD-<topic>.md`, and each agent's brief
  beside it as `YYYY-MM-DD-<topic>-<task>-brief.md`.
- Settle any item with more than one reading before launching: an agent
  cannot ask mid-run.
- A round of user feedback larger than a small change to a few files is one
  plan, with one brief per agent. Judge the round as a whole: feedback looks small one item at a time,
  which is how a main session ends up building everything in its own ever-slower
  context.

## 3. Build

When the work has UI, read `references/design-system.md`: tokens, then typed
components, then a gallery, then screens. One look per state, interaction
fixes made once in the shared component, and a side-by-side check at the target
sizes. For iOS component code, `swift-ios:build-component` does the building,
and `references/design-system.md` adds the cross-screen rules.

Never add UI automation, end-to-end or snapshot tests. Screenshots are for
review only.

## 4. Review

Before merging or showing anything, follow `references/agent-brief.md`,
sections 5 and 6, in the main session. Section 5 is the loop: build and test each
wave, then turn its failures and the remaining work into the next round's tasks,
until every task is done and the checks pass. Section 6 is the gate before the
user sees anything: the diff traces to the brief, each `Done when` has evidence,
and the screenshots hold up side by side.
