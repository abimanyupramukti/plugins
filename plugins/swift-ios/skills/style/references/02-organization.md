# 3. File & Code Organization

> See also: [`03a-whitespace-and-declarations.md`](03a-whitespace-and-declarations.md), [`03b-statements.md`](03b-statements.md) and [`03c-literals-and-attributes.md`](03c-literals-and-attributes.md) for whitespace and formatting inside a file. This file covers what goes where.

## Contents

- 3.1 File names
- 3.2 File encoding
- 3.3 Imports
- 3.4 MARK section ordering inside a type
- 3.5 Property ordering within a section
- 3.5.1 Macro-annotated properties
- 3.6 Protocol conformance
- 3.7 Vertical whitespace
- 3.8 Overloaded declarations
- 3.9 Setup and configure methods
- 3.10 Remove dead code

## 3.1 File names

- Files end in `.swift`.
- Single primary type → `MyType.swift`.
- One type's protocol conformance in its own file → `MyType+MyProtocol.swift`.
- Multiple extensions of one type → `MyType+Additions.swift`.
- Related declarations with no common type → a descriptive name like `Math.swift`.
- Most files hold one top-level type; exceptions: a class with its delegate protocol, a type with tightly coupled helpers.

## 3.2 File encoding

UTF-8. The only whitespace character permitted in source is `U+0020` (the regular space); no tabs, in indentation or elsewhere. Tab and newline in strings use escape sequences (`\t`, `\n`).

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

Use `// MARK: -` to organize a type's members. Skip empty sections; leave no empty MARKs.

```
// MARK: - Types
// MARK: - Constants
// MARK: - Subviews
// MARK: - Public Callbacks
// MARK: - Public Properties
// MARK: - Private Properties
// MARK: - Initializers
// MARK: - <Superclass> or <Main protocol>     (e.g., UIViewController, View)
// MARK: - Public Methods
// MARK: - IBAction
// MARK: - Private Methods
```

`Subviews` is one section for all view-layer properties, `@IBOutlet` declarations and programmatic subviews alike, so the file's structure mirrors the screen's. Within it, **place programmatic subviews before `@IBOutlet` declarations**: programmatic declarations carry the code-authored setup (often multi-line closure-initialized views), while IBOutlets are one-liners whose substance lives in the XIB.

```swift
// MARK: - Subviews

private let headerStackView: UIStackView = { … }()      // programmatic first
private let titleLabel: UILabel = { … }()

@IBOutlet private weak var footerView: UIView!          // IBOutlets after
@IBOutlet private weak var legacyButton: UIButton!
```

`Public Callbacks` holds closure-based event outputs (`var onTap: (() -> Void)?`), separate from data-bearing public properties so the external event surface is easy to scan. It precedes `Public Properties` because call-site readers usually care about outputs (events) before inputs (data).

- The superclass section holds its overrides; the main protocol's section (§3.6) holds the members that protocol requires, such as `body` under `// MARK: - View`. A stored property that meets a requirement stays in its property section. A type with both a superclass and a main protocol puts the superclass first.
- One blank line between methods and after each `// MARK: -` comment.

## 3.5 Property ordering within a section

Order by mutability: computed, then `let`, then `var`; group related properties with a blank line.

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

Properties annotated with macros (`@Published`, `@State`, `@Binding`, `@Observable`, `@StateObject`, `@ObservedObject`, `@EnvironmentObject`) go at the **top** of the property group, before unmacro'd properties, because they define the type's reactive surface.

Within the macro'd group, order by external mutability — most writable first:

1. `@Published var` — read-write (e.g., SwiftUI two-way bindings via `$viewModel.x`)
2. `@Published private(set) var` — read-only externally, set internally

> ⚠️ `@Published` cannot be applied to `let`. The wrapper's setter fires `objectWillChange.send()`, so it requires mutable storage; the compiler rejects `@Published let` with *"Property wrapper cannot be applied to a let constant"*. Every attribute in this list requires `var` (`@State`, `@StateObject` and `@Binding` too). (From the iOS 27 SDK, `@State` is a macro rather than a property wrapper; it still rejects `let`.)

```swift
@Published var selectedTab: Tab = .home           // bound from view via `$selectedTab`
@Published var query: String = ""

@Published private(set) var items: [Item] = []    // view reads, VM writes
@Published private(set) var isLoading = false

let serviceId: String                              // unmacro'd properties follow §3.5
private let maxItems = 50
```

This overrides §3.5's "computed → let → var" ordering *within the macro'd group only*.

**Rationale**: Macros, especially `@Published` and `@State`, declare the type's *reactive contract*, so grouping them at the top makes it obvious. Ordering by mutability mirrors call-site usage: inputs (bindings the view writes), then outputs (read-only state the view consumes).

## 3.6 Protocol conformance

| Protocol | Goes | Its code |
|---|---|---|
| **Main**: says what the type is (`View`, `Shape`, `ViewModifier`, `Layout`), or is the one protocol the type exists to implement (`LiveListingService: ListingService`) | On the declaration | Inside the type, under `// MARK: - <Protocol>` in the §3.4 order |
| **Additional, needs code** (a view controller's delegate methods, a computed `id`, a custom `==`) | Its own extension | In that extension, under a matching `// MARK: - <Protocol>` |
| **Additional, needs no code** (`Sendable`, synthesized `Equatable`, `Identifiable` met by a stored `id`) | On the declaration, not in an empty extension | None |

```swift
struct ListingCard: View, Equatable {
    // MARK: - Public Properties

    let title: String

    // MARK: - View

    var body: some View { Text(verbatim: title) }
}

// MARK: - UITableViewDelegate

extension ListingsViewController: UITableViewDelegate { ... }
```

- **Private nested types** keep every conformance on the declaration, with any code inside the type: an extension sits at file scope, where a `private` nested type isn't visible, so it would need wider access.
- **Swift needs the extension** for a conditional conformance (`extension Box: Equatable where T: Equatable { }`) or a type declared elsewhere, even when it is empty.
- **Swift rejects the extension** for an `@objc` protocol on a generic class, and for a requirement a class meets with a designated initializer (`Decodable`'s `init(from:)`). Keep those on the declaration with their code inside the type. `@objc` methods that override a superclass method or sit in a generic class stay there too.

## 3.7 Vertical whitespace

- One blank line between consecutive type members (properties, methods, nested types).
  - Always between methods.
  - Optional between consecutive simple stored properties or enum cases (logical groupings).
  - Optional between a private stored property and its public computed counterpart.
- Blank lines as needed to separate logical sub-blocks within a method body.
- Multiple consecutive blank lines are never required; if used, use them consistently.
- Single newline at end of file.

## 3.8 Overloaded declarations

Multiple `init`s, subscripts, or same-base-name methods sit consecutively, with no other code between them.

## 3.9 Setup and configure methods

Extract view setup into dedicated methods, not inline in `init` or `viewDidLoad`.

**One-time setup** — call once, from `init(frame:)` in a `UIView` or `viewDidLoad` in a `UIViewController`. Don't touch a view controller's `view` in `init`: that forces the view to load before presentation.
- `setupViews()` — add and configure subviews.
- `setupConstraints()` — activate Auto Layout constraints.

```swift
// MARK: - Constants

private enum Constant {
    static let titleTopInset: CGFloat = 16
}

// MARK: - Subviews

private let titleLabel: UILabel = {
    let label = UILabel()
    label.translatesAutoresizingMaskIntoConstraints = false
    return label
}()

// MARK: - UIViewController

override func viewDidLoad() {
    super.viewDidLoad()
    setupViews()
    setupConstraints()
}

// MARK: - Private Methods

private func setupViews() {
    view.addSubview(titleLabel)
    view.addSubview(subtitleLabel)
}

private func setupConstraints() {
    let safeArea = view.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
        titleLabel.topAnchor.constraint(
            equalTo: safeArea.topAnchor,
            constant: Constant.titleTopInset
        ),
        titleLabel.leadingAnchor.constraint(equalTo: safeArea.leadingAnchor),
        titleLabel.trailingAnchor.constraint(equalTo: safeArea.trailingAnchor),
    ])
}
```

Pin a screen's content to `safeAreaLayoutGuide`, not `view`'s edges, so it clears the status bar, navigation bar, and home indicator. Pin to the superview's edges only for backgrounds extending under the bars, or a component inside another view.

Single-view configuration that fits in `init` needs no `setupViews()`; extract only when several subviews need setup or configuration can't run at init time.

**Runtime / reusable configuration** — for components configured more than once and reusable views (table/collection cells, supplementary views), use `configure(with:)`:

```swift
func configure(with item: ListingItem) {
    titleLabel.text = item.title
    priceLabel.text = item.formattedPrice
}
```

`with:` is the default label; use another preposition (`for:`, `as:`) when it reads better at the call site.

## 3.10 Remove dead code

Delete:
- Xcode template boilerplate (`override func didReceiveMemoryWarning() { super.didReceiveMemoryWarning() }`).
- Empty placeholder methods.
- `// TODO:` and `// FIXME:` comments that give no reason.
- Commented-out code.
- Unused imports.

Two things look like dead code but aren't:
- **A migration TODO** that can't be resolved in this change, for example a hardware or screen assumption with no safe replacement yet. It stays if, on its own line above the code, it says why the change is needed, what the replacement looks like, and any lifecycle or threading concern. A bare `// TODO: fix` is dead code.
- **A deprecated forwarding wrapper** — the old method kept with `@available(*, deprecated, message:)`, forwarding to its replacement, so unmigrated callers get a warning pointing to the new API. Keep it even if nothing in the diff calls it.
