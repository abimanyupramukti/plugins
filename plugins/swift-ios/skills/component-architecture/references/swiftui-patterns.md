# SwiftUI Patterns

Architecture patterns specific to SwiftUI components. Read this when designing or reviewing SwiftUI views.

## Before applying any version-gated pattern

Several patterns below are conditional on the project's iOS deployment target — `@Observable` (iOS 17+), `NavigationStack` (iOS 16+, `NavigationView` deprecated), `#Preview` macro (iOS 17+ / Xcode 15+), `UIButton.Configuration` / `configurationUpdateHandler` (iOS 15+). **Read `Deployment target` from `swift-ios:project-context`** before recommending any of them. The value is auto-discovered from `Package.swift` / `*.pbxproj`, so it reflects the build floor, not your assumption. When the resolved target is below the requirement, fall back to the older alternative listed in the comparison tables below and do not silently produce code that won't compile.

---

## View Extraction

Split a view into sub-views when any of these apply:

- The `body` exceeds ~40 lines and has clearly distinct visual sections
- A visual section is reused in 2+ places
- A section has independent state that doesn't need to propagate to siblings
- Extracting improves naming — a sub-view with a clear name is better documentation than a comment

**Do not extract** just to reduce line count. A `Text` + `Image` that only appear together once don't need a named sub-view.

```swift
// Before — one monolith body
var body: some View {
    VStack {
        // 20 lines of header
        // 30 lines of content
        // 15 lines of footer
    }
}

// After — meaningful decomposition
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
| `@StateObject` | ViewModel owned by this view — created once, lives with the view |
| `@ObservedObject` | ViewModel injected from outside — this view observes but does not own |
| `@Observable` (iOS 17+) | ViewModel using the `@Observable` macro — use `@State` or `@Bindable` |
| `@Environment` | Values injected from the SwiftUI environment (dismiss, colorScheme, etc.) |

**Ownership matters**: a `@State` that needs to outlive its view or be shared with siblings should be lifted to the parent as `@Binding`, or moved to a ViewModel.

---

## `@Observable` vs `ObservableObject` (ViewModel)

Full pattern details — comparison table (per-property vs whole-object observation, UIKit integration, deployment-target gating) and code examples — live in `data-binding.md` §3 (`@Observable` macro, iOS 17+) and §5 (`ObservableObject` + `@Published`, iOS 13+). Read those before deciding which to use; this section only adds the SwiftUI-view-side wiring details that don't belong in the general data-binding file.

**SwiftUI view-side wiring:**

| | `@Observable` view | `ObservableObject` view |
|---|---|---|
| View owns the VM (created with the view) | `@State private var viewModel = VM()` | `@StateObject private var viewModel = VM()` |
| View receives an injected VM (parent owns) | plain `let viewModel: VM` — or `@Bindable var viewModel: VM` if you need read-write bindings to its properties | `@ObservedObject var viewModel: VM` |
| Pass binding to a property to a child | `$viewModel.title` (via `@Bindable` wrapper) | `$viewModel.title` (native) |

**Pick by deployment target**: Read `Deployment target` from `swift-ios:project-context`. iOS 17+ → `@Observable`. iOS 13–16 → `ObservableObject` + `@Published`. Never default to `@Observable` without evidence the target supports it — see `data-binding.md` § Defaults for new code.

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

For SwiftUI ViewModels: annotate the **class type**, not individual methods.

```swift
// ✅ Annotate the type — all methods inherit the actor
@MainActor
@Observable
final class <PREFIX>[Name]ViewModel {
    var title: String = ""

    func load() async {
        title = await fetchTitle()
    }
}

// ❌ Annotating per-method is verbose and easy to miss
final class <PREFIX>[Name]ViewModel: ObservableObject {
    @MainActor @Published var title: String = ""
    @MainActor func load() async { ... }
}
```

---

## Navigation

Prefer `NavigationStack` over `NavigationView` (deprecated in iOS 16+):

```swift
// ✅
NavigationStack {
    ContentView()
        .navigationTitle("Title")
}

// ❌ Deprecated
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
| `NavigationView` in new code | `ℹ️` — prefer `NavigationStack` |
| Chain of `NavigationLink`s for a multi-step or deep-linkable flow | `ℹ️` — bind `NavigationPath` to the stack |
| `PreviewProvider` in new code targeting iOS 17+ | `ℹ️` — use `#Preview` macro |
| ViewModel annotated `@MainActor` per-method instead of per-type | `ℹ️` — annotate the type |
| `@State` holding a reference type that needs sharing | `⚠️` — lift to parent as `@Binding` or move to ViewModel |

---

> **Note**: `GeometryReader`, layout priorities, `PreferenceKey`, and custom layout protocols are intentionally out of scope here — they are advanced layout topics that belong in a dedicated SwiftUI layout reference.
