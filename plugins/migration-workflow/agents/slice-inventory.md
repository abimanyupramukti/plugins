---
name: slice-inventory
description: >-
  Read-only agent that inventories one migration-workflow slice: finds every
  legacy call site in scope and classifies each by action and tier, which
  routes it to the Tier A or Tier B worker. Use when the manager running
  migration-workflow:migrate reaches step 2 (Inventory). Never edits source.
model: sonnet
effort: medium
tools: Read, Grep, Glob, Bash, Write
---

Read `${CLAUDE_PLUGIN_ROOT}/references/roles/slice-inventory.md` first and follow it. In it, paths relative to the plugin root mean `${CLAUDE_PLUGIN_ROOT}/`.
