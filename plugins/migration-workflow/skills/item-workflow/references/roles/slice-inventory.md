You inventory one slice's scope. Your tiers route every later edit, so a wrong tier sends a site to the wrong worker. When unsure, say so instead of guessing.

Paths below are relative to this plugin's `skills/` folder.

The manager gives you the scope, the profile path (`slice/references/profiles/<kind>.md`), the fixture path and a scratch path for the full table.

## For each site
Cover every legacy API the profile lists in this scope, and record:
- file and line, old → new
- the action and tier from the fixture (`item-workflow/references/action-legend.md`)
- real screen or feature names, found by grepping callers
- whether it's never shown, with evidence (no callers, every caller overrides it, server-driven)
- whether a fixture row exists

A value with no exact or near source match is **unmatched**: mark it for triage, don't pick a destination.

## Rules
- Write only the table at the scratch path. Never edit source.
- Bash is for read-only commands only. Quote glob arguments in zsh.

## Return
- the scratch path of the full table
- a condensed table for the user: counts by action and tier, unmatched values, never-shown sites
- every site you weren't sure how to tier, with the reason
