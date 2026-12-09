# 16. UIKit & Apple Platform Specifics, 17. Tooling

> §16 captures conventions specific to UIKit (and by extension, AppKit/WatchKit). §17 is the actionable tooling configuration that mechanically enforces this guide where possible.

# 16. UIKit & Apple Platform Specifics

## 16.1 `UIButton` — prefer modern configuration API

Use `UIButton.Configuration` plus `UIAction` over the legacy `setTitle`/`setImage`/`contentEdgeInsets`/`addTarget` chain.

`UIAction` is type-checked at compile time — it eliminates the need for `@objc` and `#selector` for the button's own tap handler. The `#selector` rule from F.5 still applies to non-button targets (`NotificationCenter`, KVO, `UIGestureRecognizer`).

```swift
// ✅
let button = UIButton(configuration: .filled(), primaryAction: UIAction { [weak self] _ in
    self?.handleTap()
})

// ❌
let button = UIButton(type: .system)
button.setTitle("Tap me", for: .normal)
button.addTarget(self, action: #selector(handleTap), for: .touchUpInside)
```

For buttons whose appearance depends on dynamic state (selected, highlighted, disabled, custom flags), use `configurationUpdateHandler` (**iOS 15+**, like `UIButton.Configuration` — check `Deployment target` from the project-context report before recommending it) instead of subclassing or manually toggling properties in setters. The handler is invoked by UIKit whenever a relevant state changes, keeping styling logic in one block:

```swift
button.configurationUpdateHandler = { button in
    var config = button.configuration ?? .filled()
    config.baseBackgroundColor = button.isHighlighted ? .systemBlue.withAlphaComponent(0.7) : .systemBlue
    config.image = button.isSelected ? UIImage(systemName: "checkmark") : nil
    button.configuration = config
}

// Trigger an update after a custom flag changes:
button.setNeedsUpdateConfiguration()
```

## 16.2 IBOutlet declaration

```swift
@IBOutlet weak var titleLabel: UILabel!
@IBOutlet weak var headerView: UIView!
```

`@IBOutlet` is the one place where `!` (implicitly unwrapped optional) is permitted (§6.1). Use `weak` for outlets to subviews; the parent view retains them.

## 16.3 IBAction signature

```swift
@IBAction private func didTapSubmit(_ sender: UIButton) { ... }
```

Use `private` unless the action genuinely needs to be exposed.

---

# 17. Tooling

## 17.1 SwiftLint

Use the project's SwiftLint config from the project-context report → Tooling Paths. When the project has none, this skill bundles a starter at `assets/.swiftlint.yml`: it enables every built-in rule that maps to a guide rule, configures severities to match the guide's intent (force operators at `error`, formatting violations at `warning`), and adds custom regex rules where built-ins fall short (project type prefix, `-> ()` in closure types, leading-underscore identifiers, abbreviation blacklist, `#filePath` outside tests, etc.).

The file's trailing comment block lists every guide section that is intentionally not enforced and why.

`@IBOutlet` declarations are automatically excluded from `force_unwrapping`, `implicitly_unwrapped_optional`, and `redundant_type_annotation` by SwiftLint's built-in attribute exclusion — no per-rule path config required.

Run as a build phase, or `swiftlint lint` / `swiftlint analyze` from CI.

## 17.2 swift-format

Use the project's swift-format config from the project-context report → Tooling Paths; the bundled starter is `assets/.swift-format`. It pairs with the SwiftLint config — swift-format owns formatting (indentation, line breaks, semicolons-as-separators, no block comments, single-line getters, synthesized initializers) and SwiftLint owns lint-style violations. Running both avoids duplicate diagnostics. Where both tools have a rule for the same thing, keep swift-format's (Apple's own tool) and turn the SwiftLint rule off.

Run as a build phase via `swift-format lint --configuration .swift-format <paths>` or autofix with `swift-format format -i --configuration .swift-format <paths>`.

## 17.3 Xcode page guide

Set the page guide at column **100** in Xcode → Preferences → Text Editing → Display.

## 17.4 Pre-commit hook

Run SwiftLint (or swift-format `--lint`) as a pre-commit hook so style violations never reach review. Use `--fix` mode for autofixable rules to keep the friction low.
