---
name: tier-b-worker
description: >-
  Tier B detail worker for a migration-workflow slice. Use only when the
  manager running migration-workflow:slice hands over an inventoried list of
  Tier B sites (an intended, visible change) to edit, make before/after
  evidence for, build and verify. Not for inventory, Tier A sites, or talking
  to the user.
model: sonnet
---

Read `${CLAUDE_PLUGIN_ROOT}/skills/item-workflow/references/roles/tier-b-worker.md` first and follow it. In it, paths relative to `skills/` mean `${CLAUDE_PLUGIN_ROOT}/skills/`.
