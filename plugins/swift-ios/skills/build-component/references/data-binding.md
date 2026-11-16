# Data Binding Patterns

Patterns for synchronizing state between a ViewModel and a UIKit/SwiftUI view. Read this when the project convention conflicts with the component's use case, or when choosing a binding pattern for a new component.

## Contents

- Defaults for new code
- Decision Variables
- Conflict Detection Signals

## Defaults for new code

If the project-context report doesn't pin a `ViewModel binding` convention, pick by **deployment target + framework**. Read the `Deployment target` line from project-context's Resolved Style — it auto-discovers from `Package.swift` / `*.pbxproj`, so the value reflects what the project actually compiles for.

| Framework | iOS deployment target | Default for new code |
|---|---|---|
| SwiftUI | iOS 17+ | `@Observable` macro (pattern 3) — better performance, less boilerplate |
| SwiftUI | iOS 13–16 | `ObservableObject` + `@Published` (pattern 5) |
| UIKit | any | Single `@Published` state (pattern 2) or closure-based VM (pattern 1) — choose by Combine comfort and async-source count |

If project-context reports "not detected" for deployment target, treat it as iOS 17 (the documented safe baseline), so `@Observable` is the SwiftUI default. When anything suggests an older floor (a Pod or package pinned below iOS 17, `ObservableObject` everywhere in the code), pick `ObservableObject` + `@Published` instead: `@Observable` below iOS 17 doesn't compile.

Project-context conventions still win when set — only fall back to these defaults when the project hasn't expressed an opinion.

The five patterns, with code and when each fits, are in `data-binding-patterns.md`.

---

## Decision Variables

| Variable | Points toward |
|---|---|
| Single subscriber, simple updates | Closure-based VM |
| Multiple async sources that need combining | Combine publishers |
| Multiple subscribers to same state | Combine or `@Published` |
| UIKit, avoid Combine dependency | Closure-based VM |
| UIKit, unidirectional flow wanted | Single `@Published` state |
| SwiftUI, iOS 17+ | `@Observable` |
| SwiftUI, iOS 13–16 | `ObservableObject` + `@Published` |
| Fine-grained `@Published` in UIKit | ⚠️ Anti-pattern — use single-state `@Published` or closure-based instead |

---

## Conflict Detection Signals

| Signal | Convention | Raise |
|---|---|---|
| Multiple fine-grained `@Published` properties in a UIKit ViewModel | `@Published` | `⚠️` — UIKit anti-pattern; suggest single-state `@Published` or closure-based |
| 3+ async sources updating at different rates | `closure` | `⚠️` — suggest Combine (`CombineLatest`) |
| `@Observable` with deployment target below iOS 17 | `@Observable` | `🚫` — incompatible; use `ObservableObject` instead |
| Multiple objects observing the same ViewModel | `closure` | `⚠️` — closures support one subscriber; suggest `@Published` or Combine |
| Closure-based in SwiftUI context | `closure` | `ℹ️` — SwiftUI works better with `@Observable` (iOS 17+), or `ObservableObject` + `@Published` below that |
