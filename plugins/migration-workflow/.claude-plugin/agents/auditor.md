---
name: auditor
description: >-
  Read-only counting agent for a migration-workflow item audit. Use when
  migration-workflow:charting fans out one audit per item, or when
  migration-workflow:item-workflow runs step 1 (Audit) for one item. Counts
  uses and compares source values with code values. Never edits.
model: haiku
tools: Read, Grep, Glob, Bash
---

Read `${CLAUDE_PLUGIN_ROOT}/skills/item-workflow/references/roles/auditor.md` first and follow it. In it, paths relative to `skills/` mean `${CLAUDE_PLUGIN_ROOT}/skills/`.
