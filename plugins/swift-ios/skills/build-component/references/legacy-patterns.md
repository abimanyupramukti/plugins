# Legacy Patterns

When existing patterns from older UIKit idioms are acceptable to keep, and when to migrate. Read this when working in an existing codebase that uses storyboards, XIBs, `@IBOutlet`, or `UIViewRepresentable` for bridging.

---

## Contents

- Storyboards and XIBs
- `UIViewRepresentable` for Bridging
- Objective-C Interop
- Migration Risk Assessment
- Conflict Detection Signals

## Storyboards and XIBs

### When to keep them

- The component is in a **module that already uses storyboards** — mixing programmatic layout with storyboard-based layout in the same module creates inconsistency without clear benefit
- The component is **maintained but not actively developed** — the migration cost exceeds the benefit
- The team has an explicit policy to migrate incrementally — don't change storyboard components as a side effect of a feature change

### When to migrate

- Starting a **new component** in a module that uses storyboards — new code goes programmatic; the existing module migrates over time
- The component has **frequent layout changes** — programmatic Auto Layout is faster to iterate than storyboard constraint editing
- The component **needs to be tested** with snapshot tests — storyboard-based views are harder to instantiate in test targets

### `@IBOutlet` and `@IBAction` in legacy code

Keep them as-is in existing storyboard/XIB components. Do not convert to programmatic layout as a refactor unless it's the explicit goal of the change.

```swift
// Acceptable in existing storyboard-based components:
@IBOutlet private weak var titleLabel: UILabel!
@IBAction private func didTapButton(_ sender: UIButton) { ... }
```

---

## `UIViewRepresentable` for Bridging

Acceptable when bridging a **mature UIKit component** into SwiftUI where no native SwiftUI equivalent exists:

```swift
import WebKit

struct WebContentView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> WKWebView {
        let webView = WKWebView()
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        // Reload only when the URL actually changes, to avoid redundant loads.
        if webView.url != url {
            webView.load(URLRequest(url: url))
        }
    }
}
```

**Keep the wrapper thin** — `UIViewRepresentable` should only bridge the UIKit view. No business logic, no state management.

---

## Objective-C Interop

When a UIKit component must be accessible to Objective-C:

- Use `@objc` on methods and properties that need exposure
- Prefer `NSObject` subclass over pure Swift `class` when full Objective-C compatibility is needed
- Avoid Swift-only features in the public API (`enum` with associated values, generics, `some`, `any`) — they cannot be bridged

```swift
// Exposing a callback to Objective-C:
@objc public protocol <PREFIX>[Name]ViewDelegate: AnyObject {
    func cardViewDidSelect(_ cardView: <PREFIX>[Name]View)
}
```

---

## Migration Risk Assessment

Before migrating a legacy component, evaluate:

| Factor | Low risk | High risk |
|---|---|---|
| Test coverage | Has snapshot / unit tests | No tests |
| Usage | 1-2 callers | 10+ callers across modules |
| Component stability | Actively developed | Rarely touched |
| Storyboard complexity | Simple layout | Many constraints, references to other scenes |

Migrate high-risk components only when there is a clear product reason (feature development that touches the component) or an explicit refactor sprint.

---

## Conflict Detection Signals

| Signal | Raise |
|---|---|
| New component using storyboard in a programmatic module | `⚠️` — start programmatic; don't introduce storyboards into a module that has moved past them |
| `UIViewRepresentable` wrapping a new SwiftUI-capable component | `⚠️` — write it natively in SwiftUI |
| Migrating storyboard component as a side effect of a small bug fix | `ℹ️` — scope the change; don't migrate unless it's the intent |
| `@IBOutlet force-unwrapped` on a property that was nil at runtime | `🚫` — symptom of an outlet not connected; check storyboard wiring |
