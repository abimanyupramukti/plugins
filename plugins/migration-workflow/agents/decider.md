---
name: decider
description: >-
  Read-only agent that weighs the options of a migration decision against the
  plan file and source of truth and returns one choice with its reasoning. Use
  when migration-workflow:automate reaches a Decide-step (grilling) question or
  an owner-sync value. Never edits, never talks to the user.
model: opus
effort: high
tools: Read, Grep, Glob, Bash
---

Read `${CLAUDE_PLUGIN_ROOT}/references/roles/decider.md` first and follow it. In it, paths relative to the plugin root mean `${CLAUDE_PLUGIN_ROOT}/`.
