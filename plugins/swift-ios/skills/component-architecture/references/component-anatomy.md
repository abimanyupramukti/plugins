# Component Anatomy — UIKit and SwiftUI shells

Read this when generating component code. For pure architecture questions (pattern decisions, conflict surfacing, "should I use X or Y?"), the SKILL.md body is enough — you don't need this file.

---

## UIKit shell

```swift
//  <PREFIX>[Name]View.swift

import UIKit
// Add project layout DSL import if applicable (see project-context: Layout system)
// Add project design system import if applicable (see project-context: Codebase Pointers)

final class <PREFIX>[Name]View: UIView {

    // MARK: - Constants
    private enum Constant {
        static let titleFont: UIFont = // font from project design system
        static let cornerRadius: CGFloat = 12  // reused in background + shadow layer
    }

    // MARK: - Subviews
    private lazy var titleLabel: UILabel = {
        let label = UILabel()
        label.font = Constant.titleFont
        return label
    }()

    private lazy var mainStackView: UIStackView = {
        let stack = UIStackView(arrangedSubviews: [titleLabel])
        stack.axis = .vertical
        return stack
    }()

    // MARK: - Public Callbacks
    var on[Action]: (() -> Void)?

    // MARK: - Initializers
    override init(frame: CGRect) {
        super.init(frame: frame)
        setupViews()
        setupConstraints()
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    // MARK: - Public Methods
    func configure(with model: <PREFIX>[Name]Model) { ... }

    // MARK: - Private Methods
    private func setupViews() { addSubview(mainStackView) }
    private func setupConstraints() {
        mainStackView.snp.makeConstraints { make in
            make.edges.equalToSuperview()
        }
    }
}
```

**MARK ordering** — the canonical ordering list lives in `swift-ios:style-guide → references/02-organization.md §3.4`. Apply that list here; only include sections that actually have members.

**Root container stack view** — when a UIKit component has multiple subviews that need linear arrangement, use a `UIStackView` named `mainStackView` as the single root container added to the view. All child subviews go into `mainStackView` as arranged subviews rather than being added individually to `self`. This keeps `setupViews()` and `setupConstraints()` simple: one `addSubview`, one edge-pinning constraint. Omit `mainStackView` only when the component has a single subview or requires non-stack layout (e.g., overlapping layers, absolute positioning).

**Subview lifecycle** (from project-context `Subview lifecycle`):
- `lazy` (default): `private lazy var label: UILabel = { ... }()` — deferred init, configuration closure captures `self`
- `init-time`: declare as `private let` or `private var`, initialize in `init(frame:)` before `setupViews()`

**Layout system** — the shell above uses SnapKit (`.snp.makeConstraints`); substitute the project's `Layout system` from project-context. For native constraints, set `translatesAutoresizingMaskIntoConstraints = false` on subviews and use `NSLayoutConstraint.activate([...])`.

---

## SwiftUI shell

```swift
//  <PREFIX>[Name]View.swift

import SwiftUI
// Add project design system import if applicable

public struct <PREFIX>[Name]View: View {

    // MARK: - Private Properties
    private let title: String
    private let onTap: () -> Void

    // MARK: - Initializers
    public init(title: String, onTap: @escaping () -> Void) {
        self.title = title
        self.onTap = onTap
    }

    // MARK: - View
    public var body: some View {
        ...
    }
}
```

`public struct` for shared or design-system components. `internal struct` for feature-local views.

---

## Constants organization (UIKit)

`private enum Constant` is a **quick-change surface** — adjust design decisions without reading implementation code.

| What | Rule |
|---|---|
| Colors, image names | **Always** — design-system values with no other home |
| Fonts | **Always** — store the **full font object** (weight + size together), never just the size. `static let titleFont: UIFont = DesignSystem.demiBold(16)`, not `static let titleFontSize: CGFloat = 16`. Changing weight is a one-line diff. |
| Non-localizable static strings | **Always** — reuse identifiers, date format patterns, separator strings |
| Layout values used in 2+ places | **When reused** — naming prevents hunting when a value changes |
| Layout value used exactly once | **Inline is fine** — a named constant adds boilerplate with no benefit |
| Localized strings, model/API values | **Never** |

**Semantic naming**: the name describes *what* the value represents, not *where* it structurally sits.
- ✅ `cellVerticalInset`, `sectionSpacing`, `cardHorizontalInset`, `titleFont`
- ❌ `verticalPadding`, `cardPadding`, `titleFontSize`

If the same numeric value serves two unrelated layout roles, split into two named constants even if identical — they are independent design decisions that may diverge.

**Single-use layout values belong inline, not in Constant.** The enum is a quick-change surface for design tokens (fonts, colors, strings) and reused values — not a dumping ground for every literal. Extracting a single-use inset or spacing into a named constant adds an indirection layer with no benefit: there's nothing to "quick-change" when only one line uses it.

```swift
// ✅ — single-use layout values inlined at point of use
contentStack.snp.makeConstraints { make in
    make.top.bottom.equalToSuperview().inset(2)
    make.leading.trailing.equalToSuperview().inset(3)
}
iconImageView.snp.makeConstraints { make in
    make.size.equalTo(8)
}

// ❌ — extracting single-use layout values adds boilerplate with no benefit
private enum Constant {
    static let verticalPadding: CGFloat = 2
    static let horizontalPadding: CGFloat = 3
    static let iconSize: CGFloat = 8
}
```

**Scoped grouping**: create a nested case-less enum for each logical scope once that scope has 3+ related constants. A scope can be a visual sub-component, animation group, image asset family, formatter group, or any other cohesive design/behavior area. Scopes with only one or two constants stay flat in `Constant` with semantic names.

```swift
private enum Constant {
    static let titleFont: UIFont = DesignSystem.demiBold(16)
    static let tagCornerRadius: CGFloat = 4
    static let tagHorizontalInset: CGFloat = 8

    enum Container {
        static let inset: CGFloat = 12
        static let cornerRadius: CGFloat = 16
        static let shadowRadius: CGFloat = 8
    }
    enum ActionButton {
        static let height: CGFloat = 36
        static let font: UIFont = DesignSystem.demiBold(16)
        static let horizontalInset: CGFloat = 20
    }
}
```

When a scope grows to 3+ constants, move all constants for that scope into the nested enum in the same change. Drop redundant prefixes from leaf names (`ActionButton.font` not `actionButtonFont`). Keep disambiguating qualifiers (`Container.topCornerRadius` retains `top` because *which corner* is the meaningful detail). Single-scope views with fewer than 3 constants use the flat layout — nesting adds no value.
