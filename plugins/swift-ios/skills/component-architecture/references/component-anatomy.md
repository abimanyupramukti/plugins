# Component Anatomy — UIKit and SwiftUI shells

Read this when generating component code. For pure architecture questions (pattern decisions, conflict surfacing, "should I use X or Y?"), the SKILL.md body is enough — you don't need this file.

---

## Contents

- UIKit shell
- SwiftUI shell
- Constants organization (UIKit)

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

**User-facing text inputs** — type text the view displays by where it comes from. Fixed UI copy the app ships (a button label, a screen title) is `LocalizedStringResource`, so `Text(title)` looks it up in the string catalog. Runtime data (a listing name from the API, a user's name) is `String`, shown with `Text(verbatim:)` or `Text(title)`. A `String` passed to `Text` is never localized, so typing fixed copy as `String` silently ships it untranslated. The shell's `title: String` above is for runtime data.

---

## Constants organization (UIKit)

`private enum Constant` is a **quick-change surface** — adjust design decisions without reading implementation code.

| What | Rule |
|---|---|
| Colors, image names | **Always** — design-system values with no other home |
| Fonts | **Always** — store the **full font object** (weight + size together), never just the size. `static let titleFont: UIFont = DesignSystem.demiBold(16)`, not `static let titleFontSize: CGFloat = 16`. Changing weight is a one-line diff. |
| Non-localizable static strings | **Always** — reuse identifiers, accessibility identifiers, notification names |
| Layout values — spacing, sizes, radii, durations, line counts | **Always**, even when used once — only `0` and `1` stay inline (`swift-ios:style-guide` rule 5, §5.7) |
| Font sizes | **Never as a number** — use a text style or the design-system font (see Fonts above) |
| Bar and home-indicator offsets (`20`, `44`, `64`, `88`, `34`, …) | **Never** — constrain to the safe area instead |
| Date format patterns, list separators for display | **Never** — use format styles (`date.formatted(...)`, `items.formatted()`) or `setLocalizedDateFormatFromTemplate(_:)`, which follow the user's locale |
| Localized strings, model/API values | **Never** |

**Semantic naming**: the name describes *what* the value represents, not *where* it structurally sits.
- ✅ `cellVerticalInset`, `sectionSpacing`, `cardHorizontalInset`, `titleFont`
- ❌ `verticalPadding`, `cardPadding`, `titleFontSize`

If the same numeric value serves two unrelated layout roles, split into two named constants even if identical — they are independent design decisions that may diverge.

**Single-use layout values go in Constant too.** A semantic name says what the number is for, and keeps every design decision in the component in one place to change — even the ones used once.

```swift
// ✅ — every layout value named by what it's for
private enum Constant {
    static let contentVerticalInset: CGFloat = 2
    static let contentHorizontalInset: CGFloat = 3
    static let iconSize: CGFloat = 8
}

contentStack.snp.makeConstraints { make in
    make.top.bottom.equalToSuperview().inset(Constant.contentVerticalInset)
    make.leading.trailing.equalToSuperview().inset(Constant.contentHorizontalInset)
}
iconImageView.snp.makeConstraints { make in
    make.size.equalTo(Constant.iconSize)
}

// ❌ — unnamed literals, and names that say where instead of what
contentStack.snp.makeConstraints { make in
    make.top.bottom.equalToSuperview().inset(2)
}
private enum Constant {
    static let verticalPadding: CGFloat = 2
}
```

**Scoped grouping** — the canonical rule for when and how to nest a scope's constants (the 3+ threshold, leaf-naming, and "move in the same change" details) lives in `swift-ios:style-guide → references/04-types-and-optionals.md §5.7`. This file's concern is only where the nested enum sits: as another member of `Constant`, inside the same `// MARK: - Constants` block shown in the shell above — it doesn't introduce a new MARK section.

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
