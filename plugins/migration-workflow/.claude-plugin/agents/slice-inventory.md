---
name: slice-inventory
description: >-
  Read-only inventory agent for one migration-workflow slice. Use when the
  manager running migration-workflow:slice reaches step 2 (Inventory): it finds
  every legacy call site in the scope and classifies each by action and tier,
  which decides whether it goes to the Tier A or Tier B worker. Never edits
  source.
model: sonnet
tools: Read, Grep, Glob, Bash, Write
---

Read `${CLAUDE_PLUGIN_ROOT}/skills/item-workflow/references/roles/slice-inventory.md` first and follow it. In it, paths relative to `skills/` mean `${CLAUDE_PLUGIN_ROOT}/skills/`.
