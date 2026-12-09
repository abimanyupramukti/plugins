# Agent brief

The main session plans and reviews; agents build. A good brief is the only
context the agent gets, so it carries the decisions, the rules and how to prove
the work. The review afterwards is not optional: an agent's report is a claim,
not evidence.

## Contents

- 1. Choose the runner and model
- 2. Isolation
- 3. Hard rules (dynamic)
- 4. Write the brief
- 5. Review before merging or showing

## 1. Choose the runner and model

Pick a tier for the task, then map it to a model:

| Tier | Use for |
|---|---|
| fast | mechanical sweeps, renames, scheduled digests, collecting files |
| standard | a normal feature or fix round |
| strong | architecture, tricky debugging, anything needing judgement — or keep it in the main session |

- Map tier → model from the project's `CLAUDE.md`/`AGENTS.md` or memories.
  These may name models per provider (Claude, OpenAI, DeepSeek, …) and record
  bans ("plan X is not for coding"). Respect bans.
- If nothing is recorded, ask with the question tool (AskUserQuestion in Claude
  Code), suggesting a default (Claude: Haiku / Sonnet / Opus), and offer to
  save the answer to the project's `CLAUDE.md`.
- **Before launching, tell the user in one line:** how many agents, runner,
  model, and why that many. The user expects wide fan-out, so name what caps
  the count (shared files, one device, machine load).
  For example: `3 Sonnet agents via Agent tool, standard tier: one per package for D56; more would edit the same manager file.`

## 2. Isolation

- **Code that runs changes** → its own git worktree and branch, from the
  commit that is live or the base branch, created in
  `.context/worktrees/<branch-slug>` (context-layout.md, "Worktrees"). Record the base commit in the brief.
  A worktree only contains committed work: if the task depends on uncommitted
  changes (a new rule, a check), get them committed first so the agent starts
  from them. Ask the user with the question tool when the agent has one;
  otherwise in one short message, and wait.
- **Research, probes, mockups** → no worktree; a folder in
  `.context/research/<topic>/` or `.context/mockups/<screen>/`.
- A worktree has no `.context/` (it's git-ignored). The brief gives the
  **absolute path to the main checkout's `.context/`** for reading decisions
  and writing screenshots (context-layout.md).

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
(question tool when the agent has one; otherwise one short message, and wait)
instead of assuming, and offer to save the answer to the project's `CLAUDE.md`.

## 4. Write the brief

Save it as `.context/plans/YYYY-MM-DD-<topic>-brief.md` and fill the template
in `brief-template.md`. Write for an agent that has never seen the
project: what to read first, what to change, how to check it, how to finish.
For style, follow `mattpocock-skills:writing-for-agents` when available.

Before writing, settle every item with more than one reading, using the question
tool when the agent has one (AskUserQuestion in Claude Code); otherwise list the
readings numbered in one short message, and wait. An agent cannot ask mid-run,
so a silent guess only surfaces in review.
Rewrite vague items ("make it work", "looks better") as a result that can be
observed, and give each change a `Done when` line that can pass or fail.

Scope rules to include:

- Every changed line traces to an item in the brief. A style or behaviour change
  applies only to what its item names, because a request about one component
  otherwise spreads to all of them.
- Report anything else worth changing instead of changing it. Remove only what
  your own change left unused.
- If an item turns out unclear, stop that item and report the readings, then
  carry on with the others.

Evidence rules to include:

- Run the test baseline first and report it (`N tests, N pass`).
- Screenshots: save every one to `<main>/.context/shots/<screen>/` at review
  size; **view at most 6 yourself** (fewer when images are large). A capture
  script worth rerunning goes in `<main>/.context/scripts/<topic>/`.
- No UI automation tests, end-to-end tests or snapshot tests in the project's
  test suite. Screenshots are for review only and are not committed.
- Small commits on its branch in the repo's commit convention
  (`git-workflow:commit`); never push, merge, rebase or
  deploy unless the brief explicitly says so.
- Report: commits, test counts before and after, the screenshot folder, what it
  could not check, the assumptions it made, and **every departure from the
  brief**.
- A research agent, which answers questions instead of changing code, reports
  each finding as a knowledge entry: the claim, its level, its environment and
  its evidence rows (`../../explore/references/entry-format.md`). The brief
  names the notebook question IDs it answers.

Launch the agent with the subagent tool when the agent has one (Agent in
Claude Code, `delegate_task` in T3 Code), on the tier's model and in the
background, with a short prompt that points at the brief file:
`Read <absolute path to brief> and follow it.`
Otherwise start the project's runner (`codex exec`, `claude -p`) with that
prompt as a background shell command, and tell the user the command.

End the turn with a one-line status rather than waiting on the agent: while
the turn is open, every message the user sends waits in a queue. Review when
its completion notice arrives; a new user message in the meantime can add items
to the running agent instead of starting a second one on the same files.

### Feedback rounds

The main session keeps decisions and review; the agent carries the file reads,
builds and retries, so the main context stays small for the whole project.

1. Collect the round's items into one brief, and record any that change a
   decision in `DECISIONS.md` first.
2. Items touching separate files can go to parallel agents: launch them in one
   turn, in the background, one brief each, and review each on its completion
   notice. Work that needs one shared device, port or install step runs one
   agent at a time. Without a subagent tool, run them in sequence.
3. Review the result (section 5) before showing it, then wait for the next round.

The main session makes only a single edit the user has fully specified, such as
one value or one string.

## 5. Review before merging or showing

Do this yourself, in the main session:

1. Read the report, then the diff (`git diff <base>...<branch>`). Check it
   against the brief and the decisions it cites: every changed line traces to an
   item, and every `Done when` has evidence.
2. Re-run the project's checks yourself (tests, typecheck, lint). Don't trust
   the agent's counts.
3. Look at the side-by-side state screenshots
   (design-system.md).
4. Fix a single fully specified edit yourself; send anything larger back to the
   same agent as a list.
5. Once the user accepts the round's screenshots, the screen's earlier rounds
   and its mockup are superseded: offer `project-workflow:tidy` for
   that screen (older shots in `shots/<screen>/`, `mockups/<screen>/`, with
   sizes). Every round adds a set of screenshots; left alone, a few dozen
   rounds grow `.context/` to tens of megabytes that agents then read as
   references.
6. Only then merge or hand over, using the project's git workflow skills
   (git-workflow:open-pr, git-workflow:merge).
7. After the PR merges, clean up in one step: switch the main checkout to the
   updated base, remove the merged worktrees and delete their branches (local
   and remote; context-layout.md, "Worktrees"), and offer
   `project-workflow:tidy` for the `before/` shots and anything left
   over.
8. If the user corrects something the brief should have prevented, run
   project-workflow:enforce so the next brief carries it.
