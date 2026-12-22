# Agent brief

The main session plans, reviews and makes small changes; agents build the rest.
The brief is the agent's only context, so it carries the decisions, the rules
and how to prove the work.
Review is mandatory: an agent's report is a claim, not evidence.

## Contents

- 1. Choose the runner and model
- 2. Isolation
- 3. Hard rules (dynamic)
- 4. Write the brief
- 5. Review before merging or showing

## 1. Choose the runner and model

Pick a tier (fast / standard / strong) for the task.

- The project's `CLAUDE.md`/`AGENTS.md` or memories may name models per provider
  (Claude, OpenAI, DeepSeek, …) and record bans ("plan X is not for coding").
  Those win.
- **Before launching, tell the user in one line:** how many agents, the runner,
  the model, and why that many (naming what caps the count).

## 2. Isolation

- **Code that runs changes** → the worktree and branch this goal already has,
  otherwise a new one from the live commit or the base branch, in
  `.context/worktrees/<branch-slug>` (context-layout.md, "Worktrees"). Record
  the *start commit* (the branch's tip when the agent starts) in the brief. A
  worktree contains only what is committed on its branch: if the task depends on
  changes that are uncommitted or on another branch (a new rule, a check), ask
  the user to get them onto this branch first, and wait.
- **Research, probes, mockups** → no worktree; a folder in
  `.context/research/<topic>/` or `.context/mockups/<screen>/`.
- A worktree has no `.context/` (git-ignored). The brief gives the **absolute
  path to the main checkout's `.context/`** for reading decisions and writing
  screenshots (context-layout.md).

## 3. Hard rules (dynamic)

Build the "Hard rules" section from two layers. Nothing is built in.

1. **Project layer**: rules from `CLAUDE.md`/`AGENTS.md`, memories, and the
   `DECISIONS.md` rows this task touches. Examples: "never touch the NAS or
   `.env`", "fake data only", "no comments in code", "strings in both
   languages".
2. **Task layer**: worked out from what this task can reach: its branch and
   worktree only, a throwaway port and data folder, files it must not touch,
   whether real data, production or paid external APIs are within reach.

If neither layer settles pushing, merging, deploying or real data, ask the user
and wait, and offer to save the answer to the project's `CLAUDE.md`.

## 4. Write the brief

Save it as `.context/plans/YYYY-MM-DD-<topic>-brief.md` and fill the template
in `brief-template.md`. Write for an agent that has never seen the project:
what to read first, what to change, how to check it, how to finish. Give the
goal, its acceptance criteria (`Done when`), the *invariants* (what must stay
the same) and any timebox; leave the steps to the agent, whose own plan usually
beats a script. For style,
follow `mattpocock-skills:writing-for-agents` when available.

Before writing, settle every item with more than one reading: ask the user to
pick one, and wait. An agent cannot ask mid-run, so a silent guess only
surfaces in review. Rewrite vague items ("make it work", "looks better") as an
observable result, and give each change a `Done when` line that can pass or
fail.

Scope rules to include:

- Every changed line traces to an item in the brief. A style or behaviour change
  applies only to what its item names; otherwise a request about one component
  spreads to all of them.
- Report anything else worth changing instead of changing it. Remove only what
  your own change left unused.
- If an item turns out unclear, stop that item and report the readings, then
  carry on with the others.

Evidence rules to include:

- Run the *targeted tests* (those covering the change) for a baseline first
  (`N tests, N pass`), then once when done. The full suite is the main session's.
- Screenshots: save every one to `<main>/.context/shots/<screen>/` at review
  size; **view at most 6 yourself** (fewer when images are large). A capture
  script worth rerunning goes in `<main>/.context/scripts/<topic>/`.
- No UI automation, end-to-end or snapshot tests in the project's test suite.
  Screenshots are for review only and are not committed.
- Small commits on its branch in the repo's commit convention
  (`git-workflow:commit`); never push, merge, rebase or deploy unless the
  brief explicitly says so.
- Report: commits, test counts before and after, the screenshot folder, what it
  could not check, its assumptions, and **every departure from the brief**.
- A research agent (answers questions, changes no code) reports each finding as
  a knowledge entry: the claim, its level, its environment and its evidence
  rows (`../../explore/references/entry-format.md`). The brief names the
  notebook question IDs it answers.

Launch the agent on that model with a short prompt that points at the brief
file: `Read <absolute path to brief> and follow it.` A project runner started
from the shell (`codex exec`, `claude -p`) gets the same prompt; tell the user
the command.

Review when the agent finishes. Until then the agent is its worktree's only
writer: send it a new message's items, small ones included, or hold them.

### Feedback rounds

The main session keeps decisions and review; the agent carries file reads,
builds and retries, keeping the main context small for the whole project.

1. Collect the round's items into one brief; record any that change a decision
   in `DECISIONS.md` first.
2. Items in different repos, or that change no code, can go to parallel agents,
   one brief each, reviewed as each finishes. Work that shares a worktree, device,
   port or install step runs one agent at a time.
3. Review the result (section 5) before showing it, then wait for the next round.

The main session makes a small change to a few files itself; a round with more
than that goes to an agent.

## 5. Review before merging or showing

Do this yourself, in the main session:

1. Read the report, then the diff since the start commit
   (`git diff <start commit>...<branch>`). Check it against the brief and the
   decisions it cites: every changed line traces to an item, and every
   `Done when` has evidence.
2. Run typecheck, lint and the targeted tests yourself; don't trust the agent's
   counts. Run the full suite once per goal, on the final diff before merging.
3. Look at the side-by-side state screenshots (design-system.md).
4. Make a small fix to a few files yourself; send anything larger back to the
   same agent as a list.
5. Once the user accepts the round's screenshots, the screen's earlier rounds
   and its mockup are superseded: offer `project-workflow:tidy` for that screen
   (older shots in `shots/<screen>/`, `mockups/<screen>/`, with sizes). Left
   alone, a few dozen rounds of screenshots grow `.context/` to tens of
   megabytes that agents then read as references.
6. Only then merge or hand over (`git-workflow:open-pr`, `git-workflow:merge`).
7. After the PR merges, clean up in one step: switch the main checkout to the
   updated base, remove the merged worktrees and delete their branches (local
   and remote; context-layout.md, "Worktrees"), and offer
   `project-workflow:tidy` for the `before/` shots and any leftovers.
8. If the user corrects something the brief should have prevented, run
   `project-workflow:enforce` so the next brief carries it.
