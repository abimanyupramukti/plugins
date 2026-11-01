---
name: agent-brief
description: >-
  Use when handing a coding, research or probe task to another agent — a
  subagent, a Paseo/Pi/Codex agent, or any model from another provider — or when
  the user says "brief an agent", "send this to Sonnet", "run this in a
  worktree", "delegate the build", "have an agent implement decision N", and
  when an agent reports back and its work needs reviewing before it is merged
  or shown to the user. Covers choosing the model, isolation, project-derived
  hard rules, the brief file, and the review.
---

# Agent brief

The main session plans and reviews; agents build. A good brief is the only
context the agent gets, so it carries the decisions, the rules and how to prove
the work. The review afterwards is not optional: an agent's report is a claim,
not evidence.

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
- **Before launching, tell the user in one line:** runner, model, reason.
  For example: `Sonnet via Agent tool, standard tier: feature round for D56.`

## 2. Isolation

- **Code that runs changes** → its own git worktree and branch, from the
  commit that is live or the base branch. Record the base commit in the brief.
  A worktree only contains committed work: if the task depends on uncommitted
  changes (a new rule, a check), get them committed first (ask the user) so
  the agent starts from them.
- **Research, probes, mockups** → no worktree; a folder in
  `.context/research/<topic>/` or `.context/mockups/<screen>/`.
- A worktree has no `.context/` (it's git-ignored). The brief gives the
  **absolute path to the main checkout's `.context/`** for reading decisions
  and writing screenshots (project-workflow:context-folder).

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
(question tool) instead of assuming, and offer to save the answer to the
project's `CLAUDE.md`.

## 4. Write the brief

Save it as `.context/plans/YYYY-MM-DD-<topic>-brief.md` and fill the template
in `references/brief-template.md`. Write for an agent that has never seen the
project: what to read first, what to change, how to check it, how to finish.
For style, follow `mattpocock-skills:writing-for-agents` when available.

Evidence rules to include:

- Run the test baseline first and report it (`N tests, N pass`).
- Screenshots: save every one to `<main>/.context/shots/<screen>/` at review
  size; **view at most 6 yourself** (fewer when images are large).
- No UI automation tests, end-to-end tests or snapshot tests in the project's
  test suite. Screenshots are for review only and are not committed.
- Small Conventional Commits on its branch; never push, merge, rebase or
  deploy unless the brief explicitly says so.
- Report: commits, test counts before and after, the screenshot folder, what it
  could not check, and **every departure from the brief**.

Launch the agent with a short prompt that points at the brief file:
`Read <absolute path to brief> and follow it.`

## 5. Review before merging or showing

Do this yourself, in the main session:

1. Read the report, then the diff (`git diff <base>...<branch>`). Check it
   against the brief and the decisions it cites.
2. Re-run the project's checks yourself (tests, typecheck, lint). Don't trust
   the agent's counts.
3. Look at the side-by-side state screenshots
   (project-workflow:design-system-first).
4. Fix small things yourself; send larger ones back to the same agent with
   a list.
5. Only then merge or hand over, using the project's git workflow skills
   (git-workflow:pull-request, git-workflow:automerge).
6. If the user corrects something the brief should have prevented, run
   project-workflow:enforce-feedback so the next brief carries it.
