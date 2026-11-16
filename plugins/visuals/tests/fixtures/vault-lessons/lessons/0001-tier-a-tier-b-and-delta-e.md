---
kind: lesson
id: design-system-migration-0001
title: Tier A, Tier B and ΔE00
course: Design System Migration
number: 1
minutes: 12
win: take any old colour from the 99 iOS app and its palette replacement, and say whether it is Tier A or Tier B, how visible the change is, and what evidence its PR needs. That is the question every reviewer of the stack will ask.
links:
  - "[Course map](../index.md)"
  - "[Mapping a colour](../reference/mapping-a-colour.md)"
---

## Every old colour maps to a palette colour, exactly or not

A *palette* is the fixed list of named colours the design team owns (`blue-500`, `gray-900`, …). Migrating means replacing each old colour in the app with one palette name. The project records every replacement as one row of the *migration map*: old name, old hex, new name, tier.[MigrationMap.swift](https://github.com/example/listings-ios/blob/design-system/leftover-cleanup/Packages/ListingsDesignSystem/Tests/ListingsDesignSystemTests/MigrationMap.swift){cite}

```compare
| Tier | Meaning | Evidence in the PR |
| **A** | The palette colour has **exactly** the old hex. Nothing on screen changes. | A test checks the hex: `testTierAPairsKeepTheirLightHex`. No snapshot. |
| **B** | The old colour is **not** on the palette, so it snaps to the nearest one. The screen changes a little. | One before/after snapshot per changed colour, and its own commit so it can be reverted alone. |
```

Two real rows:

```swift
MigrationPair(oldName: "UIColor.white", oldHex: 0xFFFFFF, newName: "lightNeutral100", tier: .a)
MigrationPair(oldName: "#F2F2F7",       oldHex: 0xF2F2F7, newName: "lightNeutral400", tier: .b)
```

White is exactly `light-neutral-100`: Tier A. `#F2F2F7` (iOS's grouped background) is not on the palette, so it became `light-neutral-400` `#EAEBF0`: Tier B.

## ΔE00: how far apart two colours look

Tier B needs a number for "how different". Hex distance is misleading, because the eye is more sensitive to some colour changes than others. *ΔE00* (CIEDE2000, read "delta E two-thousand") is the standard formula for how different two colours **look** to a person.[Sharma](https://www.ece.rochester.edu/~gsharma/ciede2000/){cite} About **1** is a just noticeable difference, and that threshold shifts with brightness.[JND](https://www.strollswithmydog.com/just-noticeable-difference-color/){cite}

```compare
| Old → palette | ΔE00 | What a reviewer sees |
| `#FFFFFF` → light-neutral-100 | 0.0 | Nothing: Tier A |
| `#F2F2F7` → light-neutral-400 | 1.6 | Only side by side |
| `#AAAAAA` → gray-100 | 2.5 | Slight, if you look for it |
| `#FF3B30` (system red) → red-600 | 6.5 | Clearly different red |
| `#FF7B00` → yellow-800 | 10.3 | Orange becomes mustard |
```

The project treated about **2** as "not visible side by side". Above that, the snapshot is what lets a reviewer accept the change, or push back. The last row is the nearby-places tile: a big ΔE00, but accepted because the code replaces that colour at runtime, so no user sees it.

## Try it | 4 minutes

````steps
- predict: **Predict first:** system blue `#007AFF` became `blue-500` `#216BFF`. Write down Tier A or B, and guess the ΔE00: under 2, 2–5, or over 5.
- Open the [CIEDE2000 calculator](https://metricgate.com/calculator/delta-e-ciede2000) and enter both hex colours.
- Compare with the answer: **Tier B, ΔE00 5.7**. Then find the row in `MigrationMap.swift` (search `systemBlue`) and check its `tier:`.
- Ask yourself the reviewer's question: what evidence does PR #4007 need for this row? (Look at its description on GitHub.)
````

## Check yourself

```quiz
question: `UIColor.black` became `gray-900`, whose hex is **exactly `#000000`**. Which tier?
a: Tier B, snapshot required
b: Tier A, test checks
c: Tier B, test checks
d: Tier A, snapshot required
answer: b
feedback: Same hex means nothing changes on screen: Tier A. The map test asserts the hex, so no snapshot is needed.
---
question: What does a ΔE00 of about **1** mean?
a: The hex values differ by one
b: The colours are clearly unrelated hues
c: The change always needs design approval
d: The difference is only just noticeable
answer: d
feedback: ΔE00 measures how different colours *look*; about 1 is a just noticeable difference, and the exact threshold varies with brightness.
---
question: Why does each Tier B change go in its **own commit**?
a: So it can be reverted alone
b: So the tests run much faster
c: So the hex values stay identical
d: So design can edit the commit
answer: a
feedback: Tier A is safe by construction; Tier B is a visible decision. Keeping it separate means a rejected colour can be undone without touching the safe part.
---
question: `#AAAAAA` → `gray-100` has **ΔE00 2.5**. What does its PR need?
a: Nothing, the hex test covers it
b: A new palette colour from design
c: A before and after snapshot image
d: A comment explaining the hex value
answer: c
feedback: Not the same hex, so Tier B: it needs a before/after snapshot. A new palette colour is only for colours with no acceptable match.
---
question: `#FF7B00` → `yellow-800` is **ΔE00 10.3**, yet it was accepted. Why?
a: Design approved every orange colour change
b: Code replaces that colour before display
c: Above ten the formula stops working
d: Translucent colours never need any snapshots
answer: b
feedback: It is the storyboard placeholder of the nearby-places tile; the code sets each tile's colour from the server, so users never see it. Evidence decides, not the number alone.
```

## Next

```next
Read next: [The CIEDE2000 colour-difference formula — Gaurav Sharma](https://www.ece.rochester.edu/~gsharma/ciede2000/). Read only the opening page: what the formula is for and why it replaced plain colour distance.
Keep: [Mapping a colour](../reference/mapping-a-colour.md) — tiers, ΔE00 bands, evidence.
Then: Next: lesson 0002 (coming after your score) · [Course map](../index.md)
Stuck or curious?: Ask your teacher (Claude). For example: "Why did UIKit blue `#0000FF` become blue-500 when purple-700 is nearer by ΔE00?"
```
