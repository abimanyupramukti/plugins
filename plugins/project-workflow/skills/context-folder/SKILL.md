---
name: context-folder
description: >-
  Use when deciding where a working file goes in a project's git-ignored
  .context/ folder — decisions, plans, agent briefs, screenshots, mockups,
  diagrams or visualizations, research probes, agent notes, scratch files —
  when saving or replacing screenshots or mockups of a screen, when the user
  asks to tidy, clean up, reorganize or shrink .context, or when another
  project-workflow skill needs a path. Also covers image size limits and keeping
  only the latest version of each screen.
---

# Context folder

`.context/` holds everything about a project that must not be merged into its
repo: decisions, plans, briefs, evidence and scratch work. It is git-ignored.
One layout keeps it findable for every session and every agent, and keeps it
small.

## Layout

```
.context/
  DECISIONS.md            current decisions only (see project-workflow:decision-log)
  decision-log.md         append-only history of decision changes
  plans/                  YYYY-MM-DD-<topic>.md and YYYY-MM-DD-<topic>-brief.md
  shots/<screen>/         latest screenshots of one screen or component
  shots/<screen>/before/  "before" evidence for an open PR
  mockups/<screen>/       latest mockup of one screen or component
  diagrams/<topic>/       diagrams, charts, explainers (source next to the PNG)
  research/<topic>/       probes, benchmarks, model comparisons, reports
  agents/<role>.md        an agent's own working notes
  notes/                  the user's own loose notes and handoff files
  tmp/                    scratch; safe to delete at any time
```

- Nothing goes loose at the top level except the two decision files.
- Name screens and topics in lowercase-with-hyphens, after the screen or
  component (`entry-form`, `library`, `sync-hub`), not after the task. A
  redesign of a screen then lands in the same folder as its old version.
- Before writing the first file, check that `.context/` is git-ignored
  (`git check-ignore -q .context`). If it isn't, offer to add it to
  `.gitignore`.

## Worktrees

A git worktree of the same repo is a separate folder, and the git-ignored
`.context/` is not in it. Anything working in a worktree reads and writes the
**main checkout's** `.context/` by absolute path. Resolve it with
`git worktree list --porcelain` (the first `worktree` line is the main
checkout).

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
2. Ask with the question tool (AskUserQuestion in Claude Code) before deleting.
3. Delete, and keep the new set.

Until the user confirms a new set, the old one stays untouched.

Never delete `shots/<screen>/before/` while the PR that shows it is open. After
it merges, `before/` is pruned with the rest. Never prune `plans/`,
`DECISIONS.md` or `decision-log.md`: they are small and other files link to
them. `research/` outputs are pruned only when the user asks.

## Diagrams and visualizations

Put them in `diagrams/<topic>/`, with the source (`.mmd`, `.svg`, `.html`) next
to the rendered PNG. Same latest-only rule and size limits as mockups. Keep them
local. Publish (for example as an Artifact) only when the user asks and the
project's rules allow it; some projects forbid publishing anything.

## Tidy on request

Only when the user asks to tidy or reorganize `.context/`:

1. Inventory it: `du -sh .context/*`, plus loose files at the top level.
2. Propose a move plan into the layout above, and a delete plan (old screen
   versions, caches, `node_modules`, `tmp/`), each with sizes.
3. Ask before moving or deleting anything.
4. After moving, fix paths that `DECISIONS.md`, `decision-log.md` and `plans/`
   refer to (`grep -rn` for the old paths).
