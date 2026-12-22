---
name: tidy
description: >-
  Inventories a project's .context/ folder, proposes a move plan and a delete
  plan with sizes, and changes nothing until the user approves. Use when asked
  to tidy, clean up, reorganize or shrink .context/, or when
  project-workflow:build offers it after a review round or a merge.
---

# Tidy the context folder

`project-workflow:build` owns the target layout, in
`../build/references/context-layout.md`. Read it first.

1. **Inventory**: `du -sh .context/*`, the loose files at the top level, and
   for each screen or topic, how many versions of its shots or mockups exist.
2. **Move plan**: where each loose or misplaced file goes in the layout,
   named after the screen or topic it shows. Reusable scripts go to
   `scripts/<topic>/`, not `tmp/`.
3. **Delete plan**, each item with its size. Include only what the "Keeping
   only the latest" section of `context-layout.md` allows, and nothing on its
   "Never pruned" list.
4. **Ask** before moving or deleting anything, and wait for the user's picks:
   one multi-select question per plan (move, delete), each option a group with
   its size, split into more questions past four groups.
5. **Apply**, then fix every reference to a moved path anywhere in `.context`:
   the decision files, `NOTEBOOK.md`, `knowledge/`, `plans/`, and scripts
   (`.mjs`, `.js`, `.py`, `.sh`, `package.json`), which hard-code their input
   and output folders and break silently otherwise. Find them with
   `grep -rln --exclude-dir=node_modules '<old path>' .context`, rewrite
   one file at a time, and grep again until it finds no matches. If you deleted a
   `node_modules`, say which scripts need an install before they run again.
6. Report the size before and after.
