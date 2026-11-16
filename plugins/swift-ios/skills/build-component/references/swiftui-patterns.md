# SwiftUI Patterns

Architecture patterns specific to SwiftUI components. Read this when designing or reviewing SwiftUI views.

## Contents

- Before applying any version-gated pattern
- View Extraction
- State Ownership
- `@Observable` vs `ObservableObject` (ViewModel)
- `UIViewRepresentable`
- `@MainActor` Placement
- Navigation
- Previews
- Conflict Detection Signals

## Before applying any version-gated pattern

Several patterns below are conditional on the project's iOS deployment target — `@Observable` (iOS 17+), `NavigationStack` / `NavigationSplitView` (iOS 16+; `NavigationView` is soft-deprecated, so the compiler doesn't warn), `#Preview` macro (iOS 17+ / Xcode 15+), `UIButton.Configuration` / `configurationUpdateHandler` (iOS 15+), `registerForTraitChanges` (iOS 17+; below that, override `traitCollectionDidChange(_:)`). **Read `Deployment target` from the project-context report** before recommending any of them. The value is auto-discovered from `Package.swift` / `*.pbxproj`, so it reflects the build floor, not your assumption. When the resolved target is below the requirement, fall back to the older alternative listed in the comparison tables below and do not silently produce code that won't compile.

---

## View Extraction

A view is SwiftUI's unit of redraw: when data changes, SwiftUI re-runs the `body` of the smallest view that read it. So splitting is a performance decision, not only a readability one.

**When a view has distinct sections** — header, list, footer; sidebar and main; content and counter — make each section its own `struct` conforming to `View`, whatever the body's length. Pass each one only the data it reads, so a change to one section's data redraws only that section.

**Never factor a section as a `private var header: some View` computed property or a `@ViewBuilder` helper method.** Those run as part of the parent's `body`, so every change the parent sees redraws them too.

**Don't split below the section level.** A `Text` + `Image` that only appear together once don't need a named sub-view.

```swift
// ❌ — sections as computed properties redraw with the parent
var body: some View {
    VStack {
        header
        content
        footer
    }
}

private var header: some View { ... }

// ✅ — each section is a View with narrow inputs
var body: some View {
    VStack {
        HeaderView(title: title, subtitle: subtitle)
        ContentView(items: items, onSelect: onSelect)
        FooterView(onDismiss: onDismiss)
    }
}
```

---

## State Ownership

| Use | When |
|---|---|
| `@State` | Local UI state owned by this view — not shared, not persisted |
| `@Binding` | State owned by a parent view, passed down for mutation |
| `@Observable` (iOS 17+) | ViewModel using the `@Observable` macro — own it with `@State`; receive it as a plain `let` or `@Bindable` |
| `@StateObject` (`ObservableObject`, iOS 13–16) | ViewModel owned by this view — created once, lives with the view. Only for `ObservableObject` types |
| `@ObservedObject` (`ObservableObject`, iOS 13–16) | ViewModel injected from outside — this view observes but does not own. Only for `ObservableObject` types |
| `@Environment` | Values injected from the SwiftUI environment (dismiss, colorScheme, etc.) |

**Ownership matters**: a `@State` *value* that needs to outlive its view or be shared with siblings should be lifted to the parent and passed down as `@Binding`, or moved to a ViewModel. A `@State` holding an `@Observable` *object* is already shareable: pass the reference down as a `let` (or `@Bindable`), or put it in the environment with `.environment(model)` for a deep subtree.

---

## `@Observable` vs `ObservableObject` (ViewModel)

Full pattern details — comparison table (per-property vs whole-object observation, UIKit integration, deployment-target gating) and code examples — live in `data-binding-patterns.md` §3 (`@Observable` macro, iOS 17+) and §5 (`ObservableObject` + `@Published`, iOS 13+). Read those before deciding which to use; this section only adds the SwiftUI-view-side wiring details that don't belong in the general data-binding file.

**SwiftUI view-side wiring:**

| | `@Observable` view | `ObservableObject` view |
|---|---|---|
| View owns the VM (created with the view) | `@State private var viewModel = VM()` | `@StateObject private var viewModel = VM()` |
| View receives an injected VM (parent owns) | plain `let viewModel: VM` — or `@Bindable var viewModel: VM` if you need read-write bindings to its properties | `@ObservedObject var viewModel: VM` |
| Pass binding to a property to a child | `$viewModel.title` (via `@Bindable` wrapper) | `$viewModel.title` (native) |

**Pick by deployment target**: Read `Deployment target` from the project-context report. iOS 17+ → `@Observable`. iOS 13–16 → `ObservableObject` + `@Published`. No detected target → follow `data-binding.md` § Defaults (iOS 17 baseline, so `@Observable` unless something points to an older minimum).

---

## `UIViewRepresentable`

Use only for bridging existing UIKit components that have no SwiftUI equivalent or whose SwiftUI equivalent is insufficient:

- A third-party UIKit component with no SwiftUI API
- `WKWebView`, `MKMapView`, `AVPlayerLayer`-based players
- Custom UIKit drawing with `CALayer`

**Do not use** `UIViewRepresentable` just because a component was originally UIKit. Rewrite in SwiftUI when building for a SwiftUI context.

```swift
// Legitimate use — bridging a mature third-party UIKit component
struct MapView: UIViewRepresentable {
    var coordinate: CLLocationCoordinate2D

    func makeUIView(context: Context) -> MKMapView { MKMapView() }

    func updateUIView(_ mapView: MKMapView, context: Context) {
        let region = MKCoordinateRegion(center: coordinate, latitudinalMeters: 1000, longitudinalMeters: 1000)
        mapView.setRegion(region, animated: true)
    }
}
```

---

## `@MainActor` Placement

The type-vs-per-method rule is owned by `swift-ios:style` → `references/08-memory-and-concurrency.md` §13.2: annotate the ViewModel's class type, not its individual methods. The SwiftUI-specific wrinkle: for `@Observable` ViewModels, `@MainActor` and `@Observable` both apply to the type declaration, so the two attributes stack directly above the `final class` line (see `@Observable` vs `ObservableObject` above for the deployment-target gating between the two ViewModel styles).

---

## Navigation

Use `NavigationStack` for a single column of pushed screens, or `NavigationSplitView` for sidebar/detail layouts (both iOS 16+). `NavigationView` is soft-deprecated: it compiles without a warning, so nothing but review catches it. Never write it in new code on iOS 16+; below iOS 16 it is the only option.

```swift
// ✅
NavigationStack {
    ContentView()
        .navigationTitle("Title")
}

// ❌ Soft-deprecated
NavigationView {
    ContentView()
}
```

For programmatic / data-driven flows (deep links, multi-step wizards, "pop to root"), bind a `NavigationPath` to the stack and push values onto it rather than relying on a chain of `NavigationLink`s:

```swift
@State private var path = NavigationPath()

var body: some View {
    NavigationStack(path: $path) {
        HomeView()
            .navigationDestination(for: Listing.self) { ListingDetailView(listing: $0) }
            .navigationDestination(for: SearchResult.self) { ResultView(result: $0) }
    }
}

// Deep link / programmatic push:
path.append(listing)

// Pop to root:
path = NavigationPath()
```

The value-type approach keeps deep-link parsing and "pop to root" trivial — both reduce to mutating `path`.

---

## Previews

Use the `#Preview` macro (iOS 17+, Xcode 15+) instead of `PreviewProvider`. The macro is shorter, supports multiple labeled previews per file, and supports `.previewLayout` / trait modifiers inline:

```swift
// ✅ — iOS 17+
#Preview("Default") {
    <PREFIX>CardView(title: "Hello", subtitle: "World")
}

#Preview("Long title", traits: .sizeThatFitsLayout) {
    <PREFIX>CardView(title: String(repeating: "Long ", count: 20), subtitle: "")
}

// ❌ — legacy, keep only if targeting iOS 16 or below
struct CardView_Previews: PreviewProvider {
    static var previews: some View {
        <PREFIX>CardView(title: "Hello", subtitle: "World")
    }
}
```

`#Preview` is also valid for **UIKit** views and view controllers — `#Preview { MyViewController() }` renders a UIKit instance in the canvas. Use this in mixed UIKit + SwiftUI codebases to give UIKit components the same fast-iteration loop SwiftUI gets.

---

## Conflict Detection Signals

| Signal | Raise |
|---|---|
| `UIViewRepresentable` for a new component with no UIKit dependency | `⚠️` — write in SwiftUI natively |
| `@Observable` with deployment target below iOS 17 | `🚫` — use `ObservableObject` instead |
| `NavigationView` in new code, deployment target iOS 16+ | `🚫` — use `NavigationStack` or `NavigationSplitView` |
| Distinct view sections as `private var …: some View` or `@ViewBuilder` helpers | `⚠️` — one `View` struct per section |
| Chain of `NavigationLink`s for a multi-step or deep-linkable flow | `ℹ️` — bind `NavigationPath` to the stack |
| `PreviewProvider` in new code targeting iOS 17+ | `ℹ️` — use `#Preview` macro |
| ViewModel annotated `@MainActor` per-method instead of per-type | `ℹ️` — annotate the type |
| `@State` value that siblings need | `⚠️` — lift to parent and pass down as `@Binding`, or move to ViewModel |
| `@State` holding an `@Observable` object, lifted to a `@Binding` to share it | `ℹ️` — pass the reference down, or use `.environment(model)` |

---

> **Note**: `GeometryReader`, layout priorities, `PreferenceKey`, and custom layout protocols are intentionally out of scope here — they are advanced layout topics that belong in a dedicated SwiftUI layout reference.
