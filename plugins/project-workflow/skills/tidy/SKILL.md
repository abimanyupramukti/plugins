---
name: tidy
description: >-
  Inventories a project's .context/ folder, proposes a move plan and a delete
  plan with sizes, and changes nothing until the user approves. Use when asked
  to tidy, clean up, reorganize or shrink .context/, or when
  project-workflow:build offers it after a review round or a merge.
---

# Tidy the context folder

The target layout is in `project-workflow:build`'s
`references/context-layout.md`. Read it first.

1. **Inventory**: `du -sh .context/*`, the loose files at the top level, and
   for each screen or topic, how many versions of its shots or mockups exist.
2. **Move plan**: where each loose or misplaced file goes in the layout,
   named after the screen or topic it shows. Reusable scripts go to
   `scripts/<topic>/`, not `tmp/`.
3. **Delete plan**, each item with its size. What may go and what never goes
   is the "Keeping only the latest" section of `context-layout.md`: superseded
   shot sets, mockups of built screens, `before/` shots of merged PRs, the
   "also safe to delete" items, and nothing on its "never pruned" list. The
   rules live there once so the review step and this skill can't drift apart.
4. **Ask** with the question tool (AskUserQuestion in Claude Code), one option
   per group, before moving or deleting anything; without one, list the groups
   numbered with sizes and wait for the user's picks. With the tool, use one
   multi-select question per plan (move, delete), each option a group with its
   size, split into more questions past four groups.
5. **Apply**, then fix every reference to a moved path anywhere in `.context`:
   the decision files, `NOTEBOOK.md`, `knowledge/` and `plans/`, and also scripts (`.mjs`, `.js`, `.py`,
   `.sh`, `package.json`), which hard-code their input and output folders and
   break silently otherwise. Find them with
   `grep -rln --exclude-dir=node_modules '<old path>' .context`, rewrite
   one file at a time, and grep again until nothing is left. If you deleted a
   `node_modules`, say which scripts need an install before they run again.
6. Report the size before and after.
