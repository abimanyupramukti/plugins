---
kind: evidence
id: pr-42-wrap
title: Needs card wraps around its number
pr: https://github.com/example/plugins/pull/42
branch: feat/visualize-needs-card-wrap
verdict: mixed
build: 0.11.5
devices:
  - Chrome 140, 1440px
  - Safari, 390px
---

The needs card text should wrap around its number like a news column.

## Claims

```evidence
claim: Long text wraps under the number
status: done
proof: Checked at 1440px and 390px.
image: capture-tip.png
---
claim: Short text keeps one line
status: done
output: 12 passing
  0 failing
---
claim: Dark theme keeps the contrast
status: fail
proof: The number is too faint in dark mode.
---
claim: Print layout is unchanged
status: ask
```

## Before and after | rc vs tip

```diff-images
![rc](capture-rc.png)
![tip](capture-tip.png)
```

## All captures

```gallery
![The tip capture](capture-tip.png)
![The rc capture](capture-rc.png)
![Wrapping as a GIF](capture-demo.gif)
![Wrapping as a video](capture-demo.mp4)
```

## The change

```diff
--- a/template.html
+++ b/template.html
@@ -1,3 +1,3 @@
 .need > .body { display: flow-root; }
-.need .num { margin: 0 var(--s4) 0 0; }
+.need .num { float: left; margin: 2px var(--s4) var(--s1) 0; }
```
