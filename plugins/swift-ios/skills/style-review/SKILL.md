---
name: style-review
description: >-
  Use when reviewing Swift changes for style — a PR, a diff, a file, or code
  you just generated — including "review this for style", "does this follow
  our Swift style guide?", checking a change rule by rule, or the review step
  after swift-ios:component-builder writes code.
---

# Swift Style Review

Checks Swift changes against the style guide one rule at a time. Reviewing is more reliable than remembering: holding ~130 rules while writing fails, but checking one rule against a finite diff works.

**Pick the mode first:**

- **After writing** (your own code, or `swift-ios:component-builder` step 7): review → fix every `FAIL` → review again. Stop after two passes and report anything still failing.
- **Standalone** ("review this PR / file for style"): report only. Do not edit unless the user asks.

Run the review in the current session. Hand it to a sub-agent only when your context is nearly full, and then pick a smaller, cheaper model if your agent lets you choose — checking a list against a diff doesn't need the largest model.

## Before checking

1. **Scope**: the Swift files you created or changed, or the files in the diff under review (`git diff --name-only <base>`). Check only those files; in a standalone review of an existing file, flag only lines the change touches unless asked for a full audit.
2. **Project facts**: reuse the `## Resolved Style` report from `swift-ios:project-context` if it is already in the conversation; otherwise invoke it. You need the type prefix and the design-system pointers.
3. **Lint first**: run `swift-ios:style-guide`'s SwiftLint step on the same files. This checklist covers what SwiftLint can't check; don't re-report lint findings.

## How to check

Go through **every item, for every file**. For each item write one line:

```
§5.7   FAIL  RXCardView.swift:42 — `.padding(8)` inline — move to `Constant.contentPadding`
§12.2  PASS
§11.4  N/A   no switch statements
```

`N/A` needs a reason (the construct is absent). A `FAIL` needs `file:line`, what is wrong, and the fix. Don't skip items because the code "looks fine" — the point is that each rule gets looked at once.

## Checklist

### Constants and literals

- **§5.7 Numbers live in `private enum Constant`.** Look at every numeric literal other than `0` and `1`. Violations: `.padding(8)`, `.padding(.top, 8)`, `VStack(spacing: 16)`, `.frame(width: 120)`, `.clipShape(RoundedRectangle(cornerRadius: 8))`, `constant: 4` in a layout anchor, `numberOfLines = 2`, animation durations. Fix: a semantically named `static let` in the type's `Constant` enum (nested enum for 3+ related values). Not violations: preview sample data, arithmetic on a named constant (`Constant.avatarSize / 2`).
  Two kinds get a different fix, because naming the number keeps a value that shouldn't be fixed:
  - **Font sizes** — `.font(.system(size: 16))`, `UIFont.systemFont(ofSize: 12)`. Fix: a text style (`.body`, `.preferredFont(forTextStyle:)`) or the design-system font, never `Constant.titleFontSize`.
  - **Bar and home-indicator offsets** — `20`, `44`, `64`, `88`, `34`, `49`, `83` used to clear the status bar, navigation bar, tab bar, or home indicator. Fix: constrain to `safeAreaLayoutGuide` (UIKit) or let SwiftUI's safe area apply. A `44` that is a tap-target size or row height is an ordinary constant.
- **Design system over raw values.** When `project-context` lists design-system colors or fonts, flag `UIColor.systemX` / `Color.gray` / `.font(.system(size:))` / `UIFont.systemFont` that bypass them. Fix: the project's token. (Owned by `swift-ios:component-builder`'s implementation checklist.)

### Memory

- **§12.2 `[weak self]` in every escaping closure.** Look at: UIAction handlers, `sink`, completion handlers, `DispatchQueue…async`, stored `on…` callbacks, and **`Task { }` inside a class** — including a closure nested inside one that already did `guard let self`. Violation: `self` used with no `[weak self]` in that closure's capture list. Fix: `[weak self]` + `guard let self else { return }`.
- **§12.3 Non-escaping closures don't need it.** Don't flag `map`, `forEach`, `filter`, or a lazy subview's initializer closure.
- **§15.7 No strong reference cycles between objects.** When two reference types hold each other (delegate, parent/child, owner/observer), the back-edge is `weak` (`unowned` only when lifetime is provable). Violation: `var delegate: RXCardViewDelegate?` without `weak`.

### Access control

- **§9.1 Most restrictive access that works.** Subviews, helpers, stored state, and private types are `private`. Only display inputs and event callbacks are internal/public. Violation: `lazy var titleLabel = UILabel()` without `private`.
- **§9.4 Don't loosen visibility.** A declaration that was `private`, `fileprivate`, or `private(set)` before the change keeps it. Violation: a diff that widens access to inject a dependency or reach it from a test; fix: inject through the parameter list.

### Types and concurrency

- **§8.1 `struct` by default.** A `class` is justified only by reference semantics or identity, a `deinit` lifecycle, `AnyObject` conformance, or inheritance; otherwise it should be a `struct`.
- **§13.2 `@MainActor` on the type** for ViewModels, view controllers, and coordinators whose members touch UI state — not per method.
- **§13.1 `@MainActor` on UI updates from async code.** A method that updates UIKit state from an async context is main-isolated.

### Organization

- **§3.4 MARK order**, skipping empty sections: Types, Constants, Subviews, Public Callbacks, Public Properties, Private Properties, Initializers, `<Superclass>`, Public Methods, IBAction, Private Methods. Violations: missing MARKs in a type with several sections, sections out of order, empty MARKs.
- **§3.6 Each protocol conformance in its own extension** with `// MARK: - <Protocol>`. Violation: `final class RXCell: UITableViewCell, UICollectionViewDelegate`.
- **§3.10 No dead code**: commented-out code, empty placeholder methods, Xcode template boilerplate, `// TODO:` left in production code, unused imports. Not violations: a migration TODO that states why the change is needed, what the replacement is, and any lifecycle or threading concern; and an `@available(*, deprecated)` wrapper that forwards to its replacement, even if nothing in the diff calls it.

### SwiftUI APIs

- **Soft-deprecated APIs on changed lines.** Violations: `NavigationView`, `.cornerRadius(_:)`, `.navigationBarTitle(_:)`, `.alert(isPresented:content:)` with an `Alert`, and other APIs Apple soft-deprecates — the compiler doesn't warn about them. Fix: the modern replacement (`NavigationStack` or `NavigationSplitView`, `.clipShape(RoundedRectangle(cornerRadius:))`, `.navigationTitle(_:)`, `.alert(_:isPresented:actions:message:)`). Check only lines the change touches; for an untouched usage nearby, offer the migration as a separate step instead of failing it. `NavigationStack` needs iOS 16 — below that, `NavigationView` is the only option and is `N/A`.

### Control flow and optionals

- **§11.4 Exhaustive `switch` over enums** — list every case, no `default:`, so a new case is a compile error. `default:` is fine when the input isn't enumerable (`Int`, `String`) or when many cases share one fallback.
- **§11.1–11.2 `guard` for early exits**; the happy path stays unindented, and the `else` only exits.
- **§15.2 `Optional` for absence.** Violations: `-1`, `Int.max`, or `""` returned or stored to mean "not found" / "no value".

### Naming

- **§2.12 Project prefix** on new types when `project-context` reports one.
- **§2.5 Booleans read as assertions**: `isEnabled`, `hasUnread`, `shouldReload` — not `enabled`, `unread`, `reload`.
- **§2.3 Clear at the call site**: argument labels make the call read as a phrase; no names that need the declaration to understand.

## Report

End with a summary: counts of `FAIL` / `PASS` / `N/A`, then every `FAIL` line. In after-writing mode, add what you fixed in each pass and anything still failing after the second pass.

## Source of truth

Each item summarizes a rule in `swift-ios:style-guide`'s `references/` (the § number is its heading there). Read the reference when a case is ambiguous or someone disputes a finding; `references/appendix.md` Appendix A records contested rules. If your agent cannot invoke namespaced sibling skills directly, read the sibling skill directory's `SKILL.md` and follow it inline.
