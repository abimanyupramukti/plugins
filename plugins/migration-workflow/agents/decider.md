---
name: decider
description: >-
  Read-only decision agent for migration-workflow:automate. Use when
  migration-workflow:automate reaches a Decide-step (grilling) question or an
  owner-sync value: it weighs the options against the plan file and source of
  truth and returns one choice with its reasoning. Never edits, never talks to
  the user.
model: opus
tools: Read, Grep, Glob, Bash
---

Read `${CLAUDE_PLUGIN_ROOT}/references/roles/decider.md` first and follow it. In it, paths relative to the plugin root mean `${CLAUDE_PLUGIN_ROOT}/`.
