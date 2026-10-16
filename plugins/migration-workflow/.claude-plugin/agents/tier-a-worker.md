---
name: tier-a-worker
description: >-
  Tier A detail worker for a migration-workflow slice or item step. Use when
  the manager running migration-workflow:slice hands over an inventoried list
  of Tier A sites (no observable change) to edit, add fixture rows for, build
  and verify, or when migration-workflow:item-workflow runs step 4 (Add) or
  step 6 (Delete old API). Not for inventory, Tier B sites, evidence, or
  talking to the user.
model: haiku
---

Read `${CLAUDE_PLUGIN_ROOT}/skills/item-workflow/references/roles/tier-a-worker.md` first and follow it. In it, paths relative to `skills/` mean `${CLAUDE_PLUGIN_ROOT}/skills/`.
