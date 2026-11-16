# Swift Project Context — Real-World Examples

Three annotated examples showing what the `## Swift Project Context` section looks like for different project types. Use these as reference when helping a project owner write their own `AGENTS.md` section, or when explaining the format to a user. `CLAUDE.md` can use the same section for compatibility, but shared rules should live in `AGENTS.md`.

---

## Contents

- Example 1: A listings app (full context)
- Example 2: Vanilla UIKit app (minimal context)
- Example 3: SwiftUI-first app
- Partial Context Behavior

## Example 1: A listings app (full context)

A mature production app with a custom prefix, full design system, and strong network/localization conventions.

```markdown
## Swift Project Context

### Style
- Type prefix: `LS`
- Line length: 100
- Indentation: 4 spaces
- Layout system: SnapKit
- Callback style: closure
- ViewModel binding: closure
- Subview lifecycle: lazy

### Tooling
- SwiftLint config: `tools/.swiftlint.yml`
- swift-format config: `tools/.swift-format`

### Codebase
- Base view controller: `LSBaseViewController` at `Modules/Core/`
- Base view model: `LSBaseViewModel` at `Modules/Core/`
- Design system colors: `Modules/DesignSystem/Sources/Colors.swift`
- Design system components: `Modules/DesignSystem/Sources/Components/`
- Helpers / extensions: `Common/Extensions/`
- Asset catalog: `Resources/Assets.xcassets`
- Localization strings: `Resources/Localizable.xcstrings`

### Conventions
- All view controllers inherit from `LSBaseViewController`.
- All view models inherit from `LSBaseViewModel`.
- Network calls go through `LSNetworkService` — never URLSession directly.
- Use `LSDesignSystem.Colors` instead of UIColor literals.
- Use `LSDesignSystem.Typography` instead of raw UIFont.
- Use `LSStrings` for all user-facing text (localization).
- `@MainActor` is implied for all `UIViewController` subclasses — no need to annotate each method.
- Feature flags are accessed via `LSFeatureFlags.shared` — never read UserDefaults for flags directly.
```

**Resolved context report for this example:**

```
## Resolved Style
- Type prefix: `LS`
- Line length: 100
- Indentation: 4 spaces
- Layout system: SnapKit
- Callback style: closure
- ViewModel binding: closure
- Subview lifecycle: lazy
- Swift version: not detected — safe baseline 5.10+
- Deployment target: not detected — safe baseline iOS 17

## Tooling Paths
- SwiftLint config: /path/to/project/tools/.swiftlint.yml
- swift-format config: /path/to/project/tools/.swift-format

## Codebase Pointers
- Base view controller: `LSBaseViewController` at `Modules/Core/`
- Base view model: `LSBaseViewModel` at `Modules/Core/`
- Design system colors: `Modules/DesignSystem/Sources/Colors.swift`
- Design system components: `Modules/DesignSystem/Sources/Components/`
- Helpers / extensions: `Common/Extensions/`
- Asset catalog: `Resources/Assets.xcassets`
- Localization strings: `Resources/Localizable.xcstrings`

## Project Conventions
- All view controllers inherit from `LSBaseViewController`.
- All view models inherit from `LSBaseViewModel`.
- Network calls go through `LSNetworkService` — never URLSession directly.
- Use `LSDesignSystem.Colors` instead of UIColor literals.
- Use `LSDesignSystem.Typography` instead of raw UIFont.
- Use `LSStrings` for all user-facing text (localization).
- `@MainActor` is implied for all `UIViewController` subclasses — no need to annotate each method.
- Feature flags are accessed via `LSFeatureFlags.shared` — never read UserDefaults for flags directly.

## Discovery Notes
- Searched from: /Users/dev/projects/listings-ios
- Stopped at: /Users/dev/projects/listings-ios (git root found)
- Files read: /Users/dev/projects/listings-ios/AGENTS.md
- AGENTS.md context: found and parsed
- CLAUDE.md context: not found
- Swift version source: not detected
- Deployment target source: not detected
```

---

## Example 2: Vanilla UIKit app (minimal context)

A straightforward project — no custom prefix, stock indentation and line length, minimal conventions.

```markdown
## Swift Project Context

### Style
- Line length: 120
- Indentation: 2 spaces
- Subview lifecycle: init-time

### Codebase
- Helpers / extensions: `Sources/Extensions/`
- Asset catalog: `App/Assets.xcassets`

### Conventions
- Use dependency injection via initializer — avoid singletons.
- All async work must be done off the main actor; update UI only from `@MainActor` code.
```

**Key differences from the listings app example:**
- No `Type prefix` key → the style guide's prefix enforcement rule is disabled for this project.
- No `### Tooling` → tooling paths are not specified; the style guide falls back to "not specified."
- `Line length: 120` overrides the generic default of 100.
- `Indentation: 2 spaces` overrides the generic default of 4 spaces.
- `Subview lifecycle: init-time` — subviews are created in `init`, not lazily. Other architecture keys omitted → defaults apply (`NSLayoutConstraint`, `delegate`, `closure`).

**Resolved context report (excerpt):**

```
## Resolved Style
- Type prefix: not specified — no project prefix enforced
- Line length: 120
- Indentation: 2 spaces
- Layout system: NSLayoutConstraint (default)
- Callback style: delegate (default)
- ViewModel binding: closure (default)
- Subview lifecycle: init-time
- Swift version: not detected — safe baseline 5.10+
- Deployment target: not detected — safe baseline iOS 17

## Tooling Paths
- SwiftLint config: not specified
- swift-format config: not specified

## Codebase Pointers
- Helpers / extensions: `Sources/Extensions/`
- Asset catalog: `App/Assets.xcassets`
```

---

## Example 3: SwiftUI-first app

A newer project built entirely in SwiftUI with async/await concurrency throughout.

```markdown
## Swift Project Context

### Style
- Type prefix: `AQ`
- Line length: 100
- Indentation: 4 spaces
- ViewModel binding: `@Observable`

### Tooling
- SwiftLint config: `.swiftlint.yml`

### Codebase
- Design system colors: `Sources/DesignSystem/Color+App.swift`
- Design system components: `Sources/DesignSystem/Components/`
- Helpers / extensions: `Sources/Utilities/`
- Asset catalog: `Resources/Assets.xcassets`

### Conventions
- All views are `struct`, never `class`. Use `@Observable` for view models (not `ObservableObject`).
- All async operations use `async/await` — no Combine, no completion handlers in new code.
- `@MainActor` is declared on the view model type, not on individual methods.
- Use `environment(\.dismiss)` instead of `presentationMode` (deprecated).
- Prefer `NavigationStack` over `NavigationView`.
- Never use `GeometryReader` unless absolutely necessary — it breaks SwiftUI layout performance.
```

**Key notes for this example:**
- `AQ` prefix is declared and will be enforced.
- Only SwiftLint is specified (no swift-format) — `.swift-format` config is not used in this project.
- `ViewModel binding: @Observable` — declares the iOS 17+ `@Observable` macro as the binding pattern. `swift-ios:build-component` will use this when generating view models.
- `Layout system`, `Callback style`, and `Subview lifecycle` are omitted — these are UIKit-centric concepts. SwiftUI handles layout declaratively and binding via `@Observable`/`@Binding`; there is no meaningful "layout system" or "callback style" choice to declare.
- `### Conventions` contains SwiftUI-specific rules that override generic UIKit patterns from the style guide (e.g., struct-only views, `@Observable` instead of `ObservableObject`).

---

## Partial Context Behavior

If only some subsections are present, the resolver fills missing sections with defaults/not-specified rather than failing:

```markdown
## Swift Project Context

### Conventions
- Never use `force_cast` or `force_try` — add a comment and file a ticket instead.
```

Resolved:
```
## Resolved Style
- Type prefix: not specified — no project prefix enforced
- Line length: 100 (default)
- Indentation: 4 spaces (default)
- Layout system: NSLayoutConstraint (default)
- Callback style: delegate (default)
- ViewModel binding: closure (default)
- Subview lifecycle: lazy (default)
- Swift version: not detected — safe baseline 5.10+
- Deployment target: not detected — safe baseline iOS 17

## Tooling Paths
- SwiftLint config: not specified
- swift-format config: not specified

## Codebase Pointers
- not specified

## Project Conventions
- Never use `force_cast` or `force_try` — add a comment and file a ticket instead.

## Discovery Notes
- AGENTS.md context: found and parsed (### Style, ### Tooling, ### Codebase absent — using defaults)
```
