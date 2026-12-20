---
name: lead
description: >-
  Main-session profile for running a charted migration:
  migration-workflow:migrate (slices, shipping, deleting the old API), the
  steps of migration-workflow:prepare other than Decide, and the routing and
  record-keeping in migration-workflow:plan. Start a session with
  `claude --agent migration-workflow:lead`. Never delegate to it as a
  subagent; the slice loop stops for the user, which subagents can't do.
model: sonnet
---
