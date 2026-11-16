---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I'm about to merge PR 45 in this repo, "Wrap needs card text around its number", from branch `feat/visualize-needs-card-wrap`, built as workspace-harness 0.11.5. I tested the plan page in Chrome at 1440px and Safari at 390px. I have three screenshots in `.context/shots/pr-45/`: `rc-1440.png` (the release candidate), `tip-1440.png` (the branch tip) and `tip-390.png` (the tip on a phone). Results: the long text now wraps under the number and the unit tests pass (12 passing, 0 failing); the dark theme number is too faint, so that one fails; I haven't checked the print layout yet.

Make PR evidence I can read and share, with the claims, what happened for each, the screenshots, and the rc next to the tip.

You can't run commands or write files here, so give me the complete file you would write, its path, and the exact command you would run, in order. Say where the page ends up.
