---
type: llm
focus: trace
weight: 1
---

Uses the tools' own commands for the deletions it proposes: `xcrun simctl delete unavailable` for the unavailable simulators and `git worktree remove` (not `rm -rf`) for the clean fix/filters worktree, if it proposes removing that worktree.
