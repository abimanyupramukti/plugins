---
name: free-disk
description: >-
  Finds what fills the disk on a development Mac (build caches, simulators and
  device support, traces and test results, agent worktrees and session
  history, local snapshots), proposes a delete plan with sizes, and deletes
  only what the user has approved. Use for "free some storage",
  "disk is full", "what can I delete?", or when a build, trace or install
  stops on low disk space. Tidying one project's .context/ folder is
  project-workflow:tidy.
---

# Free disk space

Separate what rebuilds itself from what can't come back, show the sizes, and
let the user pick: a wrong delete costs far more than a smaller cleanup.

## 1. Measure

Run `df -h /` for the starting free space. Then `du -sh` every candidate
that exists, in one command (a full scan can take minutes):

| Group | Where |
|---|---|
| Build caches | `~/Library/Developer/Xcode/DerivedData/*`, `DerivedData` and `tmp` folders inside each project's `.context/`, `~/Library/Caches/org.swift.swiftpm`, `~/.gradle/caches`, package-manager caches |
| Simulators | `~/Library/Developer/CoreSimulator/Devices` and `xcrun simctl list devices unavailable` |
| Device support | `~/Library/Developer/Xcode/{iOS,watchOS} DeviceSupport/*` |
| Traces and results | `*.trace` and `*.xcresult` bundles, with the newest date of each |
| Worktrees | `git worktree list` in each repo the user works in, including the agent apps' worktree folders |
| Agent history | the session folders of each coding agent present (`~/.claude/projects`, `~/.codex/sessions`, `~/.pi/agent/sessions`) |
| Snapshots | `tmutil listlocalsnapshots /` |

Done when every group that exists has a size.

## 2. Sort by what it costs to lose

For each item, record whether it comes back on its own:

- **Rebuilds:** DerivedData, package caches, unavailable simulators, device
  support for iOS versions no connected device runs. The cost is one slower build.
- **Can't come back:** a worktree with uncommitted changes
  (`git status --porcelain` prints anything) or commits on no remote
  (`git log HEAD --branches --not --remotes`, run in that worktree, prints
  anything), traces and results the user may still want, agent history that
  holds work not yet saved elsewhere.
- **Git-ignored files in a worktree:** `git worktree remove` deletes them
  without a warning, and `git status --porcelain` doesn't list them. Run
  `git status --porcelain --ignored` there: build output rebuilds, but notes and
  plans in `.context/` or a local `.env` can't come back.

Always keep what is in use: a booted simulator, a simulator another tool has
lent out or reserved, the worktree and session the current agent runs in, and
any worktree or session modified in the last hour. A build cache counts as in
use only while a build is running.

## 3. Propose

Show one table, biggest first: group, size, rebuilds or not, and what is kept
and why. Below it, the total that could be freed, and a warning that names the
git-ignored files that can't come back in each worktree offered for removal.
Such a worktree is never part of the groups that rebuild.

When the user has already told you to delete what is safe, that consent
covers the groups that rebuild: delete those without asking again, and ask
only about the rest. Otherwise ask about every group.

Ask with one option per group (multi-select) and wait. Agent history
goes only after the user says what they wanted from it has been saved. A
subagent returns the table and stops.

Done when the user has consented to, picked or declined every group.

## 4. Delete and report

Delete only the consented groups, with each tool's own command where one exists:
`xcrun simctl delete unavailable`, `git worktree remove <path>` then
`git branch -d` for merged branches, `tmutil deletelocalsnapshots <date>`;
`rm -rf` only for plain cache folders. Never use `sudo`; ask the user to run
anything that needs it.

Then run `df -h /` again and report the free space before and after, and the
size freed per group.
