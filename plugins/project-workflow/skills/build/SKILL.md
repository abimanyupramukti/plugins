---
name: build
description: >-
  One flow for building a feature, screen or project with the user: decide
  (grilling, recorded in .context/DECISIONS.md), brief a coding agent of any
  provider, build UI from the design system, and review before merging,
  starting at whichever phase the request is in. Use for "let's build X",
  "grill me on this", "change decision N", "brief an agent", "review what the
  agent did", when an agent reports back, or before a UI change is shown.
---

# Build a feature

Features are built in one flow. Settle choices first, write them down once,
hand the work to an agent with a precise brief, and review the result before
the user sees it. Each phase has its detail in `references/`. Read the file
when you enter that phase, not before.

Project working files live in the git-ignored `.context/` folder. Its layout,
image sizes and the latest-only rule are in `references/context-layout.md`.
Read that file before writing any file there.

## Find the phase

| The request is… | Start at |
|---|---|
| finding out what something can do: no settled plan, "can it", "we don't know" | `project-workflow:explore` |
| a new idea, feature or screen; choices not settled | 1. Decide |
| "change decision N", "we're no longer doing X" | 1. Decide (a change only) |
| decisions settled, work to hand off | 2. Brief |
| feedback on something built or shown | 2. Brief (one round) |
| building it yourself in this session | 3. Build |
| an agent reported back, or a UI change is about to be shown | 4. Review |

Phases run in order from there. Skip a phase only when its output already
exists, for example decisions already recorded. A single edit the user has
fully specified, such as one value or one string, goes straight to Build.

Re-check this table on every user message, not only the first. This skill
loads once, and the flow still applies to the fortieth message.

## 1. Decide

Interview the user until the choices are settled, then record them.
Read `references/decisions.md`. In short:

- Run the interview with a grilling skill when one is installed (otherwise
  in rounds, each question with a recommended answer), through the question
  tool (AskUserQuestion in Claude Code) when there are 2–4 clear options.
- Grade each fact you look up by `../explore/references/evidence.md` and
  cite knowledge IDs when a knowledge base exists.
- `.context/DECISIONS.md` holds current decisions only (stable IDs, one-row
  edits). `.context/decision-log.md` is the append-only history.
- When a sibling thread builds the same feature on another platform, keep the
  behaviour the same on both: send each decision change to that thread, and
  report a difference as a gap to close, not as an option.

## 2. Brief

Hand the build to an agent. Read `references/agent-brief.md` and
`references/brief-template.md`. In short:

- Pick a tier (fast / standard / strong), map it to a model from the
  project's rules (any provider), and tell the user the runner, model and
  reason before launching.
- Use a worktree only for code that runs, in `.context/worktrees/<branch>`.
  Point the agent at the **main checkout's** `.context/` by absolute path.
- Launch in the background: with the subagent tool when the agent has one,
  otherwise the project's runner as a background shell command. Then end the
  turn with a one-line status instead of waiting on the agent, so the user's
  messages are not queued while it works.
- Hard rules come from the project (CLAUDE.md, memories, decisions) and the
  task. If push, deploy or real data is not covered, ask the user: allowed or
  not allowed, with the question tool when the agent has one, otherwise in
  one short message, and wait.
- Save the brief to `.context/plans/YYYY-MM-DD-<topic>-brief.md`.
- Settle any item with more than one reading before launching: an agent
  cannot ask mid-run.
- Each round of user feedback is one brief. Feedback looks small one item at a
  time, and that is how a main session ends up building everything in its own
  ever-slower context.

## 3. Build

When the work has UI, read `references/design-system.md`: tokens, then typed
components, then a gallery, then screens. One look per state, interaction
fixes made once in the shared piece, and a side-by-side check at the target
sizes. For iOS component code, `swift-ios:build-component` does the
building; this file adds the cross-screen rules.

Never add UI automation, end-to-end or snapshot tests. Screenshots are for
review only.

## 4. Review

Before merging or showing anything (the steps are in `references/agent-brief.md`, section 5):

1. Read the agent's report, then the diff against the base. Every changed line
   traces to a brief item, and every `Done when` has evidence.
2. Re-run the project's checks yourself.
3. Look at the side-by-side state screenshots.
4. Fix a single fully specified edit yourself; send anything larger back to the
   agent as a list.
5. Once the round's shots are accepted, offer `project-workflow:tidy`
   for that screen: older rounds' shots and its mockup.
6. Merge or hand over with the git-workflow skills.
7. After the merge, switch to the updated base, remove merged worktrees and
   branches, and offer `project-workflow:tidy` for `before/` shots.

If the user corrects something during review that should never happen again,
run `project-workflow:enforce`.
