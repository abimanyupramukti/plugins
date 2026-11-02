---
name: tidy-context
description: >-
  Use only when the user asks to tidy, clean up, reorganize or shrink a
  project's .context/ folder — "tidy .context", "the context folder is a mess",
  "free up space in .context", "move these screenshots where they belong".
  Inventories it, proposes a move plan and a delete plan with sizes, and
  changes nothing until the user approves.
---

# Tidy the context folder

The target layout is in `project-workflow:build-feature`'s
`references/context-layout.md`. Read it first.

1. **Inventory**: `du -sh .context/*`, the loose files at the top level, and
   for each screen or topic, how many versions of its shots or mockups exist.
2. **Move plan**: where each loose or misplaced file goes in the layout,
   named after the screen or topic it shows. Reusable scripts go to
   `scripts/<topic>/`, not `tmp/`.
3. **Delete plan**, each item with its size:
   - older versions of a screen whose newer set the user has confirmed;
   - mockups of screens that are already built (their shots exist in
     `shots/<screen>/`);
   - `before/` shots whose PR has merged;
   - caches, `node_modules`, model downloads that can be fetched again, `tmp/`.

   Never in the plan: `DECISIONS.md`, `decision-log.md`, `plans/`, `before/`
   evidence for an open PR, or `research/` unless the user names it.
4. **Ask** with the question tool (AskUserQuestion in Claude Code), one option
   per group, before moving or deleting anything.
5. **Apply**, then fix every reference to a moved path anywhere in `.context`:
   the decision files and `plans/`, and also scripts (`.mjs`, `.js`, `.py`,
   `.sh`, `package.json`), which hard-code their input and output folders and
   break silently otherwise. Find them with
   `grep -rln --exclude-dir=node_modules '<old path>' .context`, rewrite
   one file at a time, and grep again until nothing is left. If you deleted a
   `node_modules`, say which scripts need an install before they run again.
6. Report the size before and after.
