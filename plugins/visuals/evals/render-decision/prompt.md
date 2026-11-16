---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
We decided to draw Mermaid diagrams in the visualize pages with Pele, vendored at 1.13.0. We looked at three options: vendor Pele (it renders in plain Node with no DOM and its colours follow our CSS tokens), load Mermaid.js from a CDN (it needs the network and a browser, and pages must work offline), and hand-draw every diagram as SVG (agents would have to write markup for the page). Today is 2026-11-13. The decision is accepted. Note that updating Pele later is a new decision.

Write this down as a decision record I can open and share.

You can't run commands or write files here, so give me the complete file you would write, its path, and the exact command you would run, in order. Say where the page ends up.
