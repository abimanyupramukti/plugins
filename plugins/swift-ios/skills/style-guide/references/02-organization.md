# 3. File & Code Organization

> See also: [`03a-whitespace-and-declarations.md`](03a-whitespace-and-declarations.md) and [`03b-statements-and-literals.md`](03b-statements-and-literals.md) for whitespace and formatting rules inside a file. This file covers what goes where; the formatting files cover how it looks once placed.

## 3.1 File names

- Files end in `.swift`.
- Single primary type → `MyType.swift`.
- One type's protocol conformance in its own file → `MyType+MyProtocol.swift`.
- Multiple extensions of one type → `MyType+Additions.swift`.
- Group of related declarations with no common type → descriptive name like `Math.swift`.
- Most files contain one top-level type. Exceptions: a class with its delegate protocol, a type with tightly-coupled helpers.

## 3.2 File encoding

UTF-8. The only whitespace character permitted in source is `U+0020` (the regular space). Tabs are forbidden in indentation and source text. Tab/newline literals in strings use escape sequences (`\t`, `\n`).

## 3.3 Imports

- Import only what you need. UIKit re-exports Foundation, so don't import both.
- Don't line-wrap imports.
- Group order, with one blank line between groups:
  1. Module-level imports (alphabetical).
  2. Specific declaration imports (`import func Darwin.C.isatty`).
  3. `@testable` imports.

```swift
import CoreLocation
import UIKit

import func Darwin.C.isatty

@testable import MyModuleUnderTest
```

## 3.4 MARK section ordering inside a type

Use `// MARK: -` to organize a type's members. Skip any section with no members — don't leave empty MARKs.

```
// MARK: - Types
// MARK: - Constants
// MARK: - Subviews
// MARK: - Public Callbacks
// MARK: - Public Properties
// MARK: - Private Properties
// MARK: - Initializers
// MARK: - <SuperclassName>     (e.g., UIViewController)
// MARK: - Public Methods
// MARK: - IBAction
// MARK: - Private Methods
```

`Subviews` is one combined section for all view-layer properties — `@IBOutlet` declarations and programmatically created subviews both live here, so the visual structure of the file mirrors the visual structure of the screen. Within this section, **place programmatic subviews before `@IBOutlet` declarations**: programmatic declarations carry substantive code-authored setup (often multi-line closure-initialized views), while IBOutlets are one-line declarations whose substance lives in the XIB. Surfacing the code-authored declarations first matches what's actually defined in the file.

```swift
// MARK: - Subviews

private let headerStackView: UIStackView = { … }()      // programmatic first
private let titleLabel: UILabel = { … }()

@IBOutlet private weak var footerView: UIView!          // IBOutlets after
@IBOutlet private weak var legacyButton: UIButton!
```

`Public Callbacks` is a distinct section for closure-based event outputs (`var onTap: (() -> Void)?`) — grouped separately from data-bearing public properties so the external event surface is easy to scan. It appears before `Public Properties` because call-site readers typically care about outputs (events) before inputs (data).

- One blank line between methods.
- One blank line after each `// MARK: -` comment.

## 3.5 Property ordering within a section

Order by mutability: computed first, then `let`, then `var`. Group related properties with a blank line.

```swift
// MARK: - Private Properties

private var fullName: String { "\(firstName) \(lastName)" }   // computed

private let dateFormatter: DateFormatter                       // let constants
private let notificationCenter: NotificationCenter

private var firstName: String                                  // stored var
private var lastName: String
private var isEditing: Bool

private var nameObserver: NSObjectProtocol?                    // related group
private var avatarObserver: NSObjectProtocol?
```

## 3.5.1 Macro-annotated properties

Properties annotated with macros (`@Published`, `@State`, `@Binding`, `@Observable`, `@StateObject`, `@ObservedObject`, `@EnvironmentObject`) appear at the **top** of the property group, before any unmacro'd properties — they define the type's reactive surface.

Within the macro'd group, order by external mutability — most writable first:

1. `@Published var` — read-write (e.g., SwiftUI two-way bindings via `$viewModel.x`)
2. `@Published private(set) var` — read-only externally, set internally

> ⚠️ `@Published` cannot be applied to `let`. The wrapper's setter is what fires `objectWillChange.send()`, so it requires mutable storage; the compiler rejects `@Published let` with *"Property wrapper cannot be applied to a let constant"*. Don't generalize this to all reactive wrappers — `@StateObject` and `@State` can be applied to `let` because they manage identity/storage internally. `@Published` always requires `var`.

```swift
@Published var selectedTab: Tab = .home           // bound from view via `$selectedTab`
@Published var query: String = ""

@Published private(set) var items: [Item] = []    // view reads, VM writes
@Published private(set) var isLoading = false

let serviceId: String                              // unmacro'd properties follow §3.5
private let maxItems = 50
```

This overrides §3.5's "computed → let → var" ordering *within the macro'd group only*. Unmacro'd properties below still follow §3.5.

**Rationale**: Macros — especially `@Published` and `@State` — declare the *reactive contract* of the type. Grouping them at the top makes that contract obvious to readers. Ordering by mutability mirrors call-site usage: inputs (bindings the view writes) first, outputs (read-only state the view consumes) second.

## 3.6 Protocol conformance — separate extensions

Each protocol conformance lives in its own extension with a matching MARK comment:

```swift
final class MyViewController: UIViewController { }

// MARK: - UITableViewDataSource
extension MyViewController: UITableViewDataSource {
    // table view data source methods
}

// MARK: - UIScrollViewDelegate
extension MyViewController: UIScrollViewDelegate {
    // scroll view delegate methods
}
```

**Exception:** `@objc` methods that override a superclass method or are in a generic class can't live in an extension — keep them in the main type.

## 3.7 Vertical whitespace

- One blank line between methods.
- One blank line between consecutive type members (properties, methods, nested types).
  - Optional between consecutive simple stored properties or enum cases (logical groupings).
  - Optional between a private stored property and its public computed counterpart.
- Blank lines as needed to separate logical sub-blocks within a method body.
- Multiple blank lines never required; if used, use consistently.
- Single newline at end of file.

## 3.8 Overloaded declarations

Multiple `init`s, subscripts, or same-base-name methods appear consecutively with no other code between them.

## 3.9 Setup and configure methods

Extract view-setup into dedicated methods rather than writing all configuration inline in `init` or `viewDidLoad`.

**One-time setup** — call from `init` (preferred) or `viewDidLoad` only once:
- `setupViews()` — add and configure subviews.
- `setupConstraints()` — activate Auto Layout constraints.

```swift
// MARK: - Subviews

private let titleLabel: UILabel = {
    let label = UILabel()
    label.translatesAutoresizingMaskIntoConstraints = false
    return label
}()

// MARK: - Initializers

init() {
    super.init(nibName: nil, bundle: nil)
    setupViews()
    setupConstraints()
}

// MARK: - Private Methods

private func setupViews() {
    view.addSubview(titleLabel)
    view.addSubview(subtitleLabel)
}

private func setupConstraints() {
    NSLayoutConstraint.activate([
        titleLabel.topAnchor.constraint(equalTo: view.topAnchor, constant: 16),
        titleLabel.leadingAnchor.constraint(equalTo: view.leadingAnchor),
        titleLabel.trailingAnchor.constraint(equalTo: view.trailingAnchor),
    ])
}
```

Single-view configuration that fits in `init` doesn't need a separate `setupViews()` call — only extract when multiple subviews need setup or when configuration can't run at init time.

**Runtime / reusable configuration** — for components called more than once, or for reusable views like table/collection cells and supplementary views, use `configure(with:)`:

```swift
func configure(with item: ListingItem) {
    titleLabel.text = item.title
    priceLabel.text = item.formattedPrice
}
```

The label `with:` is the default. Use a different preposition (`for:`, `as:`) when it reads more naturally at the call site.

## 3.10 Remove dead code

Delete:
- Xcode template boilerplate (`override func didReceiveMemoryWarning() { super.didReceiveMemoryWarning() }`).
- Empty placeholder methods.
- `// TODO:` comments left in production code.
- Commented-out code.
- Unused imports.
