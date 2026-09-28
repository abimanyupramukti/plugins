---
name: component-architecture
description: >-
  Use when designing or reviewing iOS component architecture — choosing view
  communication (closures vs. delegate vs. Combine vs. enum-closure), data
  binding (closure-based VM vs. @Published vs. @Observable), a layout system,
  or UIView/SwiftUI component internals (subview lifecycle, Constant enum
  organization, MARK structure), or deciding whether an existing architectural
  pattern fits the component being built.
---

# Swift Component Architecture

Architectural advisor for iOS UI components. Reads the project's chosen patterns via `swift-ios:project-context`, evaluates whether they fit the specific component being built, and surfaces conflicts before generating code.

## Before Applying Patterns

Always invoke `swift-ios:project-context` first. If your agent cannot invoke that skill directly, read `../project-context/SKILL.md` and run its resolver or follow it inline. Read `## Resolved Style` for:

| Key | Drives | Applies to |
|---|---|---|
| `Layout system` | Which layout tool to use | UIKit |
| `Callback style` | View communication pattern | UIKit + SwiftUI |
| `ViewModel binding` | Data binding pattern | UIKit + SwiftUI |
| `Subview lifecycle` | `lazy` vs init-time subview setup | UIKit only (SwiftUI has no equivalent concept) |

If the report opens with a warning, prepend it to your response. When it says a context file has no `## Swift Project Context` section, read that file and follow its conventions over the generic defaults; only when no context file exists do the defaults apply as-is.

## Foundations

These principles override project conventions when violated. Conventions tell you *what the project does*; foundations tell you *when it's wrong for this specific case*.

**F.1 Views hold display state, not business objects.**
Views store strings, booleans, colors, and loading flags. When a view stores a model object (User, Listing, Order) and uses it to make decisions — which buttons to show, which copy to render, whether the user can edit — that logic belongs in the ViewModel as a computed `DisplayState` struct. For a SwiftUI `@Observable` ViewModel, expose those display values as separate stored properties instead: views track each property they read, and a single `DisplayState` — computed or stored — makes every view that reads it redraw when any field changes.

**F.2 Patterns are right-sized to their use case.**
One optional callback → a closure is simpler than a 5-method delegate. Eight required callbacks → a delegate gives compile-time enforcement that closures cannot. The correct pattern matches the scale and contract of the specific use case, not the project default alone.

**F.3 Conflicts are surfaced, not silently applied.**
When a project convention is detected as a poor fit for the specific component, raise a conflict before generating code. The human decides which path to take; this skill does not override silently.

**F.4 New code uses current idioms gated by deployment target.**
Storyboards, XIBs, `UIViewRepresentable` for non-bridging use, KVO, and `@IBAction`/`@IBOutlet` patterns belong in legacy or migration contexts. New components start from the current idiom that compiles for the project's platform target. When you're working *inside* an existing legacy module (so you must match its style) or weighing a migration, see `references/legacy-patterns.md` — it covers when to keep vs. when to migrate, and an explicit risk-assessment table.

## Component Anatomy

When generating code, read `references/component-anatomy.md` — it contains the UIKit and SwiftUI shell templates (MARK structure, initializer pattern, subview lifecycle, root `mainStackView` rule) and the `private enum Constant` organization rules (when to use it, semantic naming, scoped grouping).

For SwiftUI components, also read `references/swiftui-patterns.md` before code generation. It covers `@Observable` vs `ObservableObject`, navigation, previews, UIKit bridging, and deployment-target gates that the anatomy shell intentionally omits.

For architecture questions that don't generate code (pattern decisions, conflict surfacing), skip the anatomy file — it's only needed at codegen time, and loading it for "should I use Combine or closures?" is pure context overhead.

## View Communication

Read `Callback style` from project-context, then evaluate fit against F.2:

| Convention | Apply | Conflict trigger |
|---|---|---|
| `closure` | `var on[Action]: (() -> Void)?` per event | Events form a required contract, or callers expected to handle all → suggest enum-closure or delegate |
| `delegate` | `<PREFIX><Name>ViewDelegate` protocol | Only 1 optional event → suggest closure; or events carry varying data → suggest enum-closure |
| `combine` | `AnyPublisher<Event, Never>` via `PassthroughSubject` | Single subscriber, no transforms needed → suggest closure |

For enum-closure pattern (not a project-context choice — evaluate when event payloads vary):
```swift
var onEvent: ((CardEvent) -> Void)?

enum CardEvent {
    case select
    case dismiss
    case share(url: URL)
}
```

→ Pattern details, code examples, trade-off table, optional-handling comparison: `references/view-communication.md`

## Data Binding

Read `ViewModel binding` from project-context. A value marked `(default)` means the project hasn't chosen one — pick from `references/data-binding.md` § Defaults for new code instead (for SwiftUI on iOS 17+, that's `@Observable`). Otherwise evaluate the project's choice for fit:

| Convention | Apply | Conflict trigger |
|---|---|---|
| `closure` | `var on[State]: ((DisplayState) -> Void)?`; call `bindViewModel()` from `init`/`viewDidLoad` | 3+ async sources updating independently → suggest Combine |
| `@Published` | Single `@Published var state: DisplayState`; one `sink` + cancellable | Multiple fine-grained `@Published` properties in UIKit → ⚠️ UIKit anti-pattern |
| `@Observable` | `@MainActor @Observable` class ViewModel; direct SwiftUI binding, or `withObservationTracking` for UIKit (one-shot — re-register on each change) | Check deployment target — iOS 17+ only |
| `Rx` | RxSwift `Observable` + `DisposeBag` | — |

→ Pattern details, code examples, when-each-fits, anti-pattern signals: `references/data-binding.md`

## Layout

Read `Layout system` from project-context.

For components with **4+ distinct constraint configurations** across states (loading / empty / error / full etc.): a "clear and remake" approach is safer than toggling individual constraints — stale un-deactivated constraints cause silent runtime layout conflicts.

| Layout system | Remake approach |
|---|---|
| `NSLayoutConstraint` | track installed constraints; `NSLayoutConstraint.deactivate(tracked)` + reinstall |
| `SnapKit` | `snp.remakeConstraints { }` block per state |
| Other DSL | Equivalent reset method |

→ Layout system trade-offs, multi-state examples: `references/layout-systems.md`

## Conflict Output Format

| Signal | Meaning | Blocks codegen? |
|---|---|---|
| `ℹ️` | Minor preference-level mismatch, low risk | No — generate with convention, note inline |
| `⚠️` | Clear principle violated, fixable | No — generate recommended path, offer override |
| `🚫` | Correctness or maintainability risk | Yes — require explicit decision before generating |

Compound conflicts: suggest a resolution order rather than listing all at once. Anatomy first (F.1 — move business objects to VM), then binding, then communication.

Standard conflict block:

```
[signal] [Category]: [2-line diagnosis]

Convention: [what project-context says]
[Why this matters — 1-2 sentences citing the principle]
Recommended: [what fits better for this specific component]

→ Say "[option A]" or "[option B]" to choose, or continue to apply convention.
```

## Sibling Skills

- **`swift-ios:project-context`** — always invoke first; supplies layout system, callback style, ViewModel binding, subview lifecycle
- **`swift-ios:style-guide`** — invoke after architecture decisions; enforces naming, formatting, access control, `[weak self]`, `@MainActor`
- **`swift-ios:component-builder`** — workflow orchestrator; invokes this skill during codegen

Apple's framework skills (for example `swiftui-specialist` or `uikit-app-modernization`) may load alongside this one. They decide which API to use and how it behaves — correctness, availability, deprecations, performance. This skill decides how the component is structured within the project's conventions. When the two disagree on an API, use the framework skill's choice and fit it into this skill's structure.

If your agent cannot invoke namespaced sibling skills directly, read the sibling skill directory's `SKILL.md` and follow the relevant section inline.
