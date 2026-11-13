---
kind: decision
id: decision-pele
title: Render diagrams with Pele
status: accepted
date: 2026-11-13
links:
  - "[Lesson 0001](lesson-0001.md)"
---

Mermaid blocks need to become SVG without a browser.

## Options

```options
option: Vendor Pele 1.13.0
status: chosen
reason: Renders in plain Node and its colours follow our tokens.
---
option: Load Mermaid from a CDN
status: rejected
reason: Pages must work offline.
---
option: Draw every diagram by hand
status: rejected
reason: Agents would write markup for the page.
```

## How they compare

```compare
| | Pele | Mermaid.js |
| Runs in plain Node | yes: Yes | no: No, needs a DOM |
| Works offline | yes: Yes, vendored | no: Not from a CDN |
```

```callout note
Pele is pinned at **1.13.0**; updating it is a new decision.
```
