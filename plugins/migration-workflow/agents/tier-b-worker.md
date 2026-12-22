---
name: tier-b-worker
description: >-
  Tier B detail worker for a migration-workflow slice. Use only when the
  manager running migration-workflow:migrate hands over an inventoried list of
  Tier B sites (an intended, visible change) to edit, make before/after
  evidence for, build and verify. Not for inventory, Tier A sites, or talking
  to the user.
model: sonnet
effort: medium
---

Read `${CLAUDE_PLUGIN_ROOT}/references/roles/tier-b-worker.md` first and follow it. In it, paths relative to the plugin root mean `${CLAUDE_PLUGIN_ROOT}/`.
