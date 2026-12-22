---
name: auditor
description: >-
  Read-only agent that audits one migration-workflow item: counts its uses
  and compares source values with code values. Use when
  migration-workflow:plan fans out one audit per item, or when
  migration-workflow:prepare runs step 1 (Audit) for one item. Never edits.
model: haiku
effort: low
tools: Read, Grep, Glob, Bash
---

Read `${CLAUDE_PLUGIN_ROOT}/references/roles/auditor.md` first and follow it. In it, paths relative to the plugin root mean `${CLAUDE_PLUGIN_ROOT}/`.
