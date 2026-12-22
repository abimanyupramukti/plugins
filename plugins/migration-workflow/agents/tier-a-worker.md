---
name: tier-a-worker
description: >-
  Tier A detail worker for a migration-workflow slice or item step. Use when
  the manager running migration-workflow:migrate hands over an inventoried
  list of Tier A sites (no observable change) to edit, add fixture rows for,
  build and verify, or has it delete the old API (step 6), or when
  migration-workflow:prepare runs step 4 (Add). Not for inventory, Tier B
  sites, evidence, or talking to the user.
model: haiku
effort: medium
---

Read `${CLAUDE_PLUGIN_ROOT}/references/roles/tier-a-worker.md` first and follow it. In it, paths relative to the plugin root mean `${CLAUDE_PLUGIN_ROOT}/`.
