---
kind: note
id: note-research-sections
title: Why Pele
date: 2026-11-13
source: Obsidian 1.15 changelog
files:
  - plugins/workspace-harness/core/diagram.mts
---

Pele renders ==Mermaid syntax to SVG== without a DOM.[Pele](https://pele.run){cite}

## Findings

```callout note
It renders synchronously in plain Node and escapes diagram text.[Security](https://pele.run/security){cite}
```

```swift
let renderer = "Pele"
```

````steps
- Read the README.
- Run it on a flowchart:

  ```sh
  node -e "import('pele').then((m) => console.log(m.render('flowchart LR\n A-->B').svg.length))"
  ```
````

## Sources

```sources
```
