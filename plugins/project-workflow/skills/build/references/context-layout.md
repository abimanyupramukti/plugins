# Context folder

`.context/` is the git-ignored folder for everything about a project that must
not be merged into its repo: decisions, plans, briefs, evidence and scratch
work. One layout keeps it findable by every session and agent, and small.

## Contents

- Layout
- Worktrees
- Images
- Keeping only the latest
- Diagrams and visualizations

## Layout

```
.context/
  DECISIONS.md            current decisions only (see decisions.md)
  decision-log.md         append-only history of decision changes
  NOTEBOOK.md             an exploration's notebook (project-workflow:explore)
  knowledge/              the knowledge base (project-workflow:explore)
  loop.md                 failures of the running build loop (agent-brief.md,
                          section 5); deleted when the goal is done
  plans/                  YYYY-MM-DD-<topic>.md and one
                          YYYY-MM-DD-<topic>-<task>-brief.md per agent
  shots/<screen>/         latest screenshots of one screen or component
  shots/<screen>/before/  "before" evidence for an open PR
  mockups/<screen>/       latest mockup of one screen or component
  diagrams/<topic>/       diagrams, charts, explainers (source next to the PNG)
  research/<topic>/       probes, benchmarks, model comparisons, reports
  scripts/<topic>/        helper scripts kept for reuse (screenshot capture,
                          data builds); their package.json, never node_modules
  agents/<role>.md        an agent's own working notes
  notes/                  the user's own loose notes and handoff files
  tmp/                    scratch; safe to delete at any time
  worktrees/<branch>/     git worktrees for agents' branches (see Worktrees)
```

- Nothing goes loose at the top level except the two decision files,
  `NOTEBOOK.md` and `loop.md`.
- Scripts worth running again go in `scripts/<topic>/`, not `tmp/`: `tmp/` may
  be wiped at any time.
- Name screens and topics in kebab-case, after the screen or component
  (`entry-form`, `library`, `sync-hub`), not after the task. A redesign of a
  screen then lands in the same folder as its old version.
- Before writing the first file, check that `.context/` is git-ignored
  (`git check-ignore -q .context`). If it isn't, offer to add it to
  `.gitignore`.

## Worktrees

One worktree and one branch per *goal* (the whole feature, screen or project,
across its briefs and feedback rounds) in each repo. Reuse the one
`git worktree list` shows; create one only when there is none. Work in it is
*serialized*, main session included: one wave of agents at a time, each agent on
its own files, and the main session commits before the next wave starts. Extra worktrees cost disk and scatter the work.

Create a new one inside the project, in
`<main checkout>/.context/worktrees/<branch-slug>`
(`git worktree add .context/worktrees/feat-search -b feat/search <base>`).
They stay git-ignored, next to their project, and easy to find and remove.
Worktrees created anywhere else get forgotten and outlive their branches. When
a runner picks its own worktree path (an orchestrator, an isolation option),
give it this path if it accepts one; otherwise note in the brief where the
worktree went.

A worktree is a separate checkout, and the git-ignored `.context/` is not in
it. Anything working in a worktree reads and writes the **main checkout's**
`.context/` by absolute path. Resolve it with `git worktree list --porcelain`
(the first `worktree` line is the main checkout).

After the branch merges, remove its worktree (`git worktree remove <path>`)
and delete the branch, local and remote, once `git status` in the worktree is
clean.

## Images

Save at review size, not device resolution. Full resolution wastes disk and
overflows agents' image-token limits.

- Web: capture with `deviceScaleFactor: 1`, only at the widths the check needs
  (typically 390×844, 320×640, 1280×800).
- iOS simulator: downscale to 1× points, e.g. `sips -Z 852 shot.png` for a
  393×852 device.
- PNG, longest edge at most 1600 px. A side-by-side comparison sheet may be up
  to 2400 px wide.
- File names: `<state>-<width>.png` (`empty-390.png`, `chosen-320.png`).

## Keeping only the latest

When the user confirms a new mockup or screenshot set for a screen (or its work
merges), the older files of **that screen** are replaced:

1. List the files that would be deleted, with their total size.
2. Ask before deleting, and wait.
3. Delete, and keep the new set.

Until the user confirms a new set, the old one stays untouched.

**A mockup ends when its screen is built.** Once the screen is implemented and
its screenshots are in `shots/<screen>/`, the shots are the reference; a mockup
beside them is a stale second version that agents may build from by mistake. In
the review step that takes those shots, run the steps above for
`mockups/<screen>/`: list it with its size, ask, and delete it. Mockups for
screens not built yet stay.

**After a merge.** When a screen's PR merges, its `before/` shots are no longer
evidence for anything. Run the steps above for its `shots/<screen>/before/` and
any mockup still left.

**Also safe to delete**, after asking: caches, `node_modules`, model downloads
that can be fetched again, `tmp/`, and worktrees whose branch has merged and
whose `git status` is clean. Remove a worktree with `git worktree remove`, never
`rm`, which leaves git's worktree records behind.

**Never pruned:** `plans/`, `DECISIONS.md`, `decision-log.md`, `NOTEBOOK.md`
and `knowledge/` (small, and other files link to them); `before/` shots while
the PR that shows them is open; a worktree with an unmerged branch or
uncommitted changes. `research/` is pruned only when the user names it.

## Diagrams and visualizations

Put them in `diagrams/<topic>/`, with the source (`.mmd`, `.svg`, `.html`) next
to the rendered PNG. Same latest-only rule and size limits as mockups. Keep them
local. Publish only when the user asks and the project's rules allow it; some
projects forbid publishing anything.
