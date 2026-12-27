# Agent brief

The main session plans, builds, tests, reviews and makes small changes; agents
write the rest of the code.
The brief is the agent's only context, so it carries the decisions, the rules
and how to prove the work.
Review is mandatory: an agent's report is a claim, not evidence.

## Contents

- 1. Choose the runner and model
- 2. Isolation
- 3. Hard rules (dynamic)
- 4. Write the brief
- 5. Run the loop
- 6. Review before merging or showing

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
  the *start commit* (the branch's tip before the first wave) in the plan and each brief. A
  worktree contains only what is committed on its branch: if the task depends on
  changes that are uncommitted or on another branch (a new rule, a check), ask
  the user to get them onto this branch first, and wait. All agents of a wave
  share this worktree, since none of them edits another's files.
- **Research, probes, mockups** → no worktree; a folder in
  `.context/research/<topic>/` or `.context/mockups/<screen>/`.
- A worktree has no `.context/` (git-ignored). The brief gives the **absolute
  path to the main checkout's `.context/`** for reading decisions
  (context-layout.md).

## 3. Hard rules (dynamic)

Build the "Hard rules" section from two layers. Nothing is built in.

1. **Project layer**: rules from `CLAUDE.md`/`AGENTS.md`, memories, and the
   `DECISIONS.md` rows this task touches. Examples: "never touch the NAS or
   `.env`", "fake data only", "no comments in code", "strings in both
   languages".
2. **Task layer**: worked out from what this task can reach: its branch and
   worktree only, files it must not touch,
   whether real data, production or paid external APIs are within reach.

If neither layer settles pushing, merging, deploying or real data, ask the user
and wait, and offer to save the answer to the project's `CLAUDE.md`.

## 4. Write the brief

First write the plan, `.context/plans/YYYY-MM-DD-<topic>.md`: the waves, each
task's result, files, dependencies and test cases, the targeted test command, and
the screenshots to take (sizes, states, and a side-by-side sheet of every element
that shows the same state). The plan is yours; agents don't get it.

Then write one brief per agent, `.context/plans/YYYY-MM-DD-<topic>-<task>-brief.md`,
from the template in `brief-template.md`. Write for an agent that has never seen
the project: what to read first, what to change, how to check it, how to finish.
Give the
goal, its acceptance criteria (`Done when`), the *invariants* (what must stay
the same) and any timebox; leave the steps to the agent, whose own plan usually
beats a script. For style,
follow `mattpocock-skills:writing-for-agents` when available.

Before writing, settle every item with more than one reading: ask the user to
pick one, and wait. An agent cannot ask mid-run, so a silent guess only
surfaces in review. Rewrite vague items ("make it work", "looks better") as an
observable result, and give each change a `Done when` line that can pass or
fail.

Split work too big for one agent into *atomic tasks*: one result each, with its
files, the tasks it depends on and its test cases. A *wave* is the tasks of one
round of the loop (section 5):

- Tasks share a wave only when they touch different files and don't need each
  other's results. Two tasks that need the same file become one task, or go in
  different waves. A task that depends on a failing one waits.
- Every wave builds on its own, so a failure belongs to that wave.
- Shared types and function signatures go in the first wave, so later tasks
  write against something real.

Write the test cases yourself, each as an input and an expected result taken from
the decisions; when the expected result isn't settled, ask the user and wait. One
agent per wave turns them into test code, separate from the feature agents even
when there is only one of those, and the feature agents don't edit those tests:
an agent that tests its own reading of the brief passes even when that reading is
wrong. Give both sides the same exact types and function signatures, or the names
they each guess won't match.

Scope rules to include:

- Every changed line traces to an item in the brief. A style or behaviour change
  applies only to what its item names; otherwise a request about one component
  spreads to all of them.
- Report anything else worth changing instead of changing it. Remove only what
  your own change left unused.
- If an item turns out unclear, stop that item and report the readings, then
  carry on with the others.

Evidence rules to include:

- Run only checks that need no build and read only the agent's own files: lint and
  a syntax check. A typecheck reads the whole project, so it fails on other agents'
  half-written files. Never build, run tests, start the app or use a simulator:
  the main session does that once per wave, so agents don't compete for the
  machine or repeat each other.
- No UI automation, end-to-end or snapshot tests in the project's test suite.
  Screenshots are for review only and are not committed.
- Leave the changes uncommitted; never push, merge, rebase or deploy.
- Report: files changed, what it could not check, its assumptions, and **every
  departure from the brief**.
- A research agent (answers questions, changes no code) reports each finding as
  a knowledge entry: the claim, its level, its environment and its evidence
  rows (`../../explore/references/entry-format.md`). The brief names the
  notebook question IDs it answers.

Launch the agent on that model with a short prompt that points at the brief
file: `Read <absolute path to brief> and follow it.` A project runner started
from the shell (`codex exec`, `claude -p`) gets the same prompt; tell the user
the command.

Until the wave's agents finish, they are the worktree's only writers: send a new
message's items, small ones included, to the agent that owns those files, or hold
them.

### Feedback rounds

The main session keeps decisions, checks and review; agents carry file reads and
edits, keeping the main context small for the whole project.

1. Collect the round's items into one plan, with one brief per agent; record any that change a decision
   in `DECISIONS.md` first.
2. Items in different repos, or that change no code, can go to parallel agents,
   one brief each, reviewed as each finishes. Items in the same repo go in waves
   (section 4).
3. Check and review the result (sections 5 and 6) before showing it, then wait
   for the next round.

The main session makes a small change to a few files itself; a round with more
than that goes to an agent.

## 5. Run the loop

Run the targeted tests (those covering the brief) once before the first wave, as
a baseline: a test that already fails is not the wave's failure. Then repeat these
steps until every task is done and the checks pass:

1. Create the round's tasks from the open failures and the remaining work. The
   first round has no failures.
2. Decide who does them, again every round. When they add up to a small change in a
   few files, do them all yourself, tests included, without a written plan or
   briefs: an agent starts without context, so a brief would cost more than the
   edit. Otherwise update the plan and launch one agent per task (section 4).
3. When the round's edits are finished, build, typecheck and run its targeted tests
   yourself, in one run. Write the full log to a file and read only the errors and
   failed tests, so build output doesn't fill the context that has to last the
   whole project.
4. If something fails, decide whether the code or the test is wrong, and group the
   failures by cause. Each group becomes a fix task in the next round, beside new
   tasks that don't depend on it. A delegated fix goes to the agent that owns the
   file.
5. Record failures in `.context/loop.md`: open ones in full, and one line for each
   fixed one (cause and fix). That line is how you notice a failure that comes
   back, or two fixes that undo each other. Give each agent only its own open
   failures.
6. A failure that survives two fixes, or comes back after being fixed, goes to one
   debugging agent (strong tier) with everything tried so far. Only that agent may
   build for itself, and only while no other agent is editing. If it can't fix it
   either, stop the loop and tell the user what fails, what was tried and what is
   left.
7. Commit only when everything passes, in the repo's convention
   (`git-workflow:commit`, without its pull request offer, since more work
   follows). Each commit is then a working version to go back to.

Delete `loop.md` when the goal is done.

## 6. Review before merging or showing

Do this yourself, in the main session:

1. Read the reports, then the diff since the start commit
   (`git diff <start commit>...<branch>`). Check it against the brief and the
   decisions it cites: every changed line traces to an item, and every
   `Done when` has evidence.
2. Run lint. The typecheck and targeted tests already passed in section 5; run the
   full suite once per goal, on the final diff before merging.
3. Start the app on a throwaway port and data folder where it needs them. Take the
   state screenshots the plan lists, into
   `<main>/.context/shots/<screen>/` at review size, and look at them side by side
   (design-system.md). A capture script worth rerunning goes in
   `<main>/.context/scripts/<topic>/`.
4. Turn review findings into tasks for another round of section 5.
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
