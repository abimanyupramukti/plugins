# Swift Style Review

Checks Swift changes against the style rules one at a time: holding ~130 rules while writing fails, but checking one rule at a time against a finite diff works.

**Pick the mode first:**

- **After writing** (your own code, or `swift-ios:build-component`'s review step): review → fix every `FAIL` → review again. Stop after two passes and report anything still failing.
- **Standalone** ("review this PR / file for style"): report only. Do not edit unless the user asks.

Run the review in the current session. Hand it to a sub-agent only when the change is too large to check well in one pass, on the standard tier (checking a list against a diff doesn't need the strongest). Give it the file list, the project conventions you found, the mode and this file's path; it starts with none of your context.

## Before checking

1. **Scope**: the Swift files you created or changed, or the files in the diff under review (`git diff --name-only <base>`). Check only those files; in a standalone review of an existing file, flag only lines the change touches unless a full audit is requested.
2. **Project facts**: reuse the project conventions already found in this conversation; otherwise look them up (`../SKILL.md` §Before applying any rule). This checklist needs the written rules, the type prefix and the design system.
3. **Lint first**: run the lint step in `../SKILL.md` §Run the linter after writing on the same files. This checklist covers what SwiftLint can't check; don't re-report lint findings.

## How to check

Go through **every item, for every file**. For each item write one line:

```
§5.7   FAIL  RXCardView.swift:42 — `.padding(8)` inline — move to `Constant.contentPadding`
§12.2  PASS
§11.4  N/A   no switch statements
```

`N/A` needs a reason (the construct is absent); `FAIL` needs `file:line`, what is wrong, and the fix. Don't skip items because the code "looks fine": each rule gets looked at once.

## Checklist

### Constants and literals

- **§5.7 Numbers live in `private enum Constant`.** Check every numeric literal other than `0` and `1`. Violations: `.padding(8)`, `.padding(.top, 8)`, `VStack(spacing: 16)`, `.frame(width: 120)`, `.clipShape(RoundedRectangle(cornerRadius: 8))`, `constant: 4` in a layout anchor, `numberOfLines = 2`, animation durations. Fix: a semantically named `static let` in the type's `Constant` enum (nested enum for 3+ related values). Not violations: preview sample data and arithmetic on a named constant (`Constant.avatarSize / 2`).
  Two kinds get a different fix, because naming the number keeps a value that shouldn't be fixed:
  - **Font sizes** — `.font(.system(size: 16))`, `UIFont.systemFont(ofSize: 12)`. Fix: a text style (`.body`, `.preferredFont(forTextStyle:)`) or the design-system font, never `Constant.titleFontSize`.
  - **Bar and home-indicator offsets** — `20`, `44`, `64`, `88`, `34`, `49`, `83` used to clear the status bar, navigation bar, tab bar, or home indicator. Fix: constrain to `safeAreaLayoutGuide` (UIKit) or let SwiftUI's safe area apply. A `44` that is a tap-target size or row height is an ordinary constant.
- **Design system over raw values.** When the project has design-system colors or fonts, flag `UIColor.systemX` / `Color.gray` / `.font(.system(size:))` / `UIFont.systemFont` that bypass them. Fix: the project's token. (Owned by `swift-ios:build-component`'s implementation checklist.)

### Memory

- **§12.2 `[weak self]` in every escaping closure.** Check UIAction handlers, `sink`, completion handlers, `DispatchQueue…async`, stored `on…` callbacks, and **`Task { }` inside a class** — including a closure nested inside one that already did `guard let self`. Violation: `self` used without `[weak self]` in the closure's capture list. Fix: `[weak self]` + `guard let self else { return }`.
- **§12.3 Non-escaping closures don't need it.** Don't flag `map`, `forEach`, `filter`, or a lazy subview's initializer closure.
- **§15.7 No strong reference cycles between objects.** When two reference types hold each other (delegate, parent/child, owner/observer), the back-reference is `weak` (`unowned` only when lifetime is provable). Violation: `var delegate: RXCardViewDelegate?` without `weak`.

### Access control

- **§9.1 Most restrictive access that works.** Subviews, helpers, stored state, and private types are `private`. Only display inputs and event callbacks are internal/public. Violation: `lazy var titleLabel = UILabel()` without `private`.
- **§9.4 Don't loosen visibility.** A declaration that was `private`, `fileprivate`, or `private(set)` before the change keeps it. Violation: a diff that widens access to inject a dependency or reach it from a test; fix: inject through the parameter list.

### Types and concurrency

- **§8.1 `struct` by default.** A `class` is justified only by reference semantics or identity, a `deinit` lifecycle, `AnyObject` conformance, or inheritance.
- **§13.2 `@MainActor` on the type** for ViewModels, view controllers, and coordinators whose members touch UI state — not per method.
- **§13.1 `@MainActor` on UI updates from async code.** A method that updates UIKit state from an async context is main-isolated.

### Organization

- **§3.4 MARK order**, skipping empty sections: Types, Constants, Subviews, Public Callbacks, Public Properties, Private Properties, Initializers, `<Superclass>` or `<Main protocol>`, Public Methods, IBAction, Private Methods. Violations: missing MARKs in a type with several sections, misordered sections, empty MARKs.
- **§3.6 Extensions only for additional protocols that need code**, each under `// MARK: - <Protocol>`. Violations: `final class RXCell: UITableViewCell, UICollectionViewDelegate` with the delegate methods in the class; `extension RXCard: Sendable {}` or another empty extension that the declaration could replace; `extension RXCard: View { … }`, because the main protocol belongs on the declaration with its code inside the type. Not violations: `struct RXCard: View, Equatable` with synthesized `==`, a type that exists to implement one protocol (`struct RXLiveSearch: RXSearching`), a conditional conformance in an empty extension, a conformance Swift rejects in an extension (an `@objc` protocol on a generic class), and a private nested type with all its conformances on the declaration.
- **§3.10 No dead code**: commented-out code, empty placeholder methods, Xcode template boilerplate, a `// TODO:` or `// FIXME:` with no reason, unused imports. Not violations: a `// TODO:` or `// FIXME:` that gives its reason; a migration TODO that states why the change is needed, what the replacement is, and any lifecycle or threading concern; and an `@available(*, deprecated)` wrapper that forwards to its replacement, even if nothing in the diff calls it.

### SwiftUI APIs

- **Soft-deprecated APIs on changed lines.** Violations: `NavigationView`, `.cornerRadius(_:)`, `.navigationBarTitle(_:)`, `.alert(isPresented:content:)` with an `Alert`, and other APIs Apple soft-deprecates — the compiler doesn't warn about them. Fix: the modern replacement (`NavigationStack` or `NavigationSplitView`, `.clipShape(RoundedRectangle(cornerRadius:))`, `.navigationTitle(_:)`, `.alert(_:isPresented:actions:message:)`). Check only lines the change touches; offer the migration of an untouched usage nearby as a separate step instead of failing it. `NavigationStack` needs iOS 16 — below that, `NavigationView` is the only option and is `N/A`.

### Control flow and optionals

- **§11.4 Exhaustive `switch` over enums** — list every case, no `default:`, so a new case is a compile error. `default:` is fine when the input isn't enumerable (`Int`, `String`) or when many cases share one fallback.
- **§11.1–11.2 `guard` for early exits**; the happy path stays unindented, and the `else` only exits.
- **§15.2 `Optional` for absence.** Violations: `-1`, `Int.max`, or `""` returned or stored to mean "not found" / "no value".

### Naming

- **§2.12 Project prefix** on new types when the project uses one.
- **§2.5 Booleans read as assertions**: `isEnabled`, `hasUnread`, `shouldReload` — not `enabled`, `unread`, `reload`.
- **§2.3 Clear at the call site**: argument labels make the call read as a phrase; no names that need the declaration to understand.

## Report

End with a summary: counts of `FAIL` / `PASS` / `N/A`, then every `FAIL` line. In after-writing mode, add what you fixed in each pass and anything still failing after the second pass.

## Source of truth

Each item summarizes a rule in this skill's other reference files (the § number is its heading there; `../SKILL.md` §Topic index says which file). Read the reference when a case is ambiguous or a finding is disputed; `appendix.md` Appendix A records contested rules.
