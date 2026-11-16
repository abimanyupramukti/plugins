# Data Binding Patterns

Patterns for synchronizing state between a ViewModel and a UIKit/SwiftUI view. Read this when the project convention conflicts with the component's use case, or when choosing a binding pattern for a new component.

## Contents

- Defaults for new code
- The Patterns
- Decision Variables
- Conflict Detection Signals

## Defaults for new code

If `swift-ios:project-context` doesn't pin a `ViewModel binding` convention, pick by **deployment target + framework**. Read the `Deployment target` line from project-context's Resolved Style — it auto-discovers from `Package.swift` / `*.pbxproj`, so the value reflects what the project actually compiles for.

| Framework | iOS deployment target | Default for new code |
|---|---|---|
| SwiftUI | iOS 17+ | `@Observable` macro (pattern 3) — better performance, less boilerplate |
| SwiftUI | iOS 13–16 | `ObservableObject` + `@Published` (pattern 5) |
| UIKit | any | Single `@Published` state (pattern 2) or closure-based VM (pattern 1) — choose by Combine comfort and async-source count |

If project-context reports "not detected" for deployment target, treat it as iOS 17 (the documented safe baseline), so `@Observable` is the SwiftUI default. When anything suggests an older floor (a Pod or package pinned below iOS 17, `ObservableObject` everywhere in the code), pick `ObservableObject` + `@Published` instead: `@Observable` below iOS 17 doesn't compile.

Project-context conventions still win when set — only fall back to these defaults when the project hasn't expressed an opinion.

---

## The Patterns

### 1. Closure-based ViewModel (UIKit)

```swift
final class <PREFIX>[Name]ViewModel {
    var onStateUpdate: ((DisplayState) -> Void)?

    func load() {
        // ... fetch data ...
        onStateUpdate?(DisplayState(title: "Hello", isLoading: false))
    }
}

final class <PREFIX>[Name]View: UIView {
    private var viewModel: <PREFIX>[Name]ViewModel?

    func bindViewModel(_ viewModel: <PREFIX>[Name]ViewModel) {
        self.viewModel = viewModel
        viewModel.onStateUpdate = { [weak self] state in
            self?.configure(with: state)
        }
    }

    private func configure(with state: DisplayState) {
        // full reconfiguration from state
    }
}
```

Call `bindViewModel()` from the owning view controller's `viewDidLoad`, or from the view's `init` when the ViewModel is injected at creation time.

**Fits when:**
- Single subscriber (the view that owns the ViewModel)
- Synchronous or simple async updates
- No Combine dependency desired
- State updates are infrequent or coarse-grained

**Breaks down when:**
- 3+ async data sources update independently at different rates (network, user events, real-time feed) — managing multiple closure calls and partial-state renders becomes fragile
- Multiple objects need to observe the same ViewModel state

---

### 2. Single `@Published` state (UIKit + Combine)

```swift
final class <PREFIX>[Name]ViewModel: ObservableObject {
    @Published private(set) var state: DisplayState = .loading
}

final class <PREFIX>[Name]ViewController: UIViewController {
    private var cancellables = Set<AnyCancellable>()

    override func viewDidLoad() {
        super.viewDidLoad()
        viewModel.$state
            .receive(on: RunLoop.main)
            .sink { [weak self] state in self?.configure(with: state) }
            .store(in: &cancellables)
    }
}
```

One subscription, one `configure(with:)` call. The view always reacts to the full state — no partial-state render problem.

**Fits when:**
- The ViewModel has a single source-of-truth state enum/struct that drives the entire view
- Unidirectional data flow is the goal (state → view, events → ViewModel)
- The team is comfortable managing `cancellables`
- The state is naturally representable as a flat enum or struct

**Breaks down when:**
- The state struct becomes a dumping ground with 15+ properties — signals the model is too coarse

**Anti-pattern to avoid: fine-grained `@Published` in UIKit**

```swift
// ❌ Don't do this in UIKit ViewModels:
final class BadViewModel {
    @Published var isLoading: Bool = false
    @Published var title: String = ""
    @Published var items: [Item] = []
    @Published var errorMessage: String? = nil
}
// → 4 separate sink subscriptions in viewDidLoad, 4 cancellables,
//   partial-state renders when isLoading fires before items updates.
//   SwiftUI tolerates this shape because it re-renders the whole
//   observing view on any change; UIKit has no such safety net.
```

---

### 3. `@Observable` macro (iOS 17+)

```swift
@MainActor
@Observable
final class <PREFIX>[Name]ViewModel {
    var title: String = ""  // runtime data (e.g. from the API); fixed UI copy would be LocalizedStringResource
    var isLoading: Bool = false
    var items: [Item] = []
}

// SwiftUI view — automatic observation:
struct <PREFIX>[Name]View: View {
    @State private var viewModel = <PREFIX>[Name]ViewModel()

    var body: some View {
        Text(viewModel.title) // re-renders when title changes
    }
}
```

Mark the class `@MainActor` (§13.2 of `swift-ios:style-guide`'s `08-memory-and-concurrency.md`): views read it on the main actor, so without the annotation a background write can race a view's read. The exception is a project whose default actor isolation is already the main actor (`SWIFT_DEFAULT_ACTOR_ISOLATION`).

**Fits when:**
- SwiftUI project targeting iOS 17+
- Fine-grained property observation is actually desired — each view redraws only when a property it read changes
- You want to move away from `ObservableObject` / `@Published` boilerplate

**Breaks down when:**
- Deployment target is below iOS 17 — use `ObservableObject` + `@Published` instead
- UIKit integration — `@Observable` requires `withObservationTracking` for UIKit; Combine-based `@Published` is simpler

**`@Observable` vs `ObservableObject`:**

| | `@Observable` (iOS 17+) | `ObservableObject` (iOS 13+) |
|---|---|---|
| Observation granularity | Per-property (only changed properties trigger renders) | Whole-object (any `@Published` change re-renders all consumers) |
| Boilerplate | Less — `@Observable` macro handles it | More — `@Published` on each property |
| UIKit use | `withObservationTracking` (awkward) | `sink` on `$property` (natural Combine) |
| SwiftUI integration | `@State` / `@Bindable` | `@StateObject` / `@ObservedObject` |

> **Wiring matters:** hold an `@Observable` view model with `@State` (view-owned) or inject it as a plain `let` / `@Bindable`. Applying `@StateObject`/`@ObservedObject` to an `@Observable` type **silently fails to trigger updates** — those wrappers are for `ObservableObject`.

---

### 4. Combine publishers on ViewModel (UIKit)

```swift
final class <PREFIX>[Name]ViewModel {
    private let _stateSubject = PassthroughSubject<DisplayState, Never>()
    var statePublisher: AnyPublisher<DisplayState, Never> {
        _stateSubject.eraseToAnyPublisher()
    }

    // Or combine multiple sources:
    var consolidatedState: AnyPublisher<DisplayState, Never> {
        Publishers.CombineLatest3(userPublisher, networkPublisher, pricingPublisher)
            .map { user, network, pricing in DisplayState(user: user, network: network, pricing: pricing) }
            .eraseToAnyPublisher()
    }
}

// View:
viewModel.statePublisher
    .receive(on: RunLoop.main)
    .sink { [weak self] state in self?.configure(with: state) }
    .store(in: &cancellables)
```

**Fits when:**
- **3+ async data sources** update independently (user state, network status, live pricing feed) — `CombineLatest` / `merge` gives a single coherent state emission point
- **Event transformation** needed before view update (debounce, throttle, distinctUntilChanged)
- **Multiple subscribers** need the same state stream

**Breaks down when:**
- Single data source — Combine overhead is not justified
- Team is not comfortable with Combine operators — the mental model cost is real
- Simple synchronous updates — closure-based VM is cleaner

---

### 5. `ObservableObject` + `@Published` (SwiftUI, iOS 13–16)

```swift
final class <PREFIX>[Name]ViewModel: ObservableObject {
    @Published var title: String = ""
    @Published var isLoading: Bool = false
}

struct <PREFIX>[Name]View: View {
    @StateObject private var viewModel = <PREFIX>[Name]ViewModel()

    var body: some View {
        if viewModel.isLoading {
            ProgressView()
        } else {
            Text(viewModel.title)
        }
    }
}
```

Multiple `@Published` properties are the normal shape *in SwiftUI*, but they don't give fine-grained updates: any `@Published` change fires the object's `objectWillChange`, and every view observing the object re-renders, whichever property it read. Per-property tracking is what `@Observable` adds. Avoid this shape in UIKit (see anti-pattern above).

**Fits when:**
- SwiftUI app targeting iOS 13–16, where `@Observable` isn't available
- The ViewModel is observed by one view or a small subtree, so whole-object re-renders stay cheap

**Prefer `@Observable` if targeting iOS 17+** — it has better performance and less boilerplate.

---

## Decision Variables

| Variable | Points toward |
|---|---|
| Single subscriber, simple updates | Closure-based VM |
| Multiple async sources that need combining | Combine publishers |
| Multiple subscribers to same state | Combine or `@Published` |
| UIKit, avoid Combine dependency | Closure-based VM |
| UIKit, unidirectional flow wanted | Single `@Published` state |
| SwiftUI, iOS 17+ | `@Observable` |
| SwiftUI, iOS 13–16 | `ObservableObject` + `@Published` |
| Fine-grained `@Published` in UIKit | ⚠️ Anti-pattern — use single-state `@Published` or closure-based instead |

---

## Conflict Detection Signals

| Signal | Convention | Raise |
|---|---|---|
| Multiple fine-grained `@Published` properties in a UIKit ViewModel | `@Published` | `⚠️` — UIKit anti-pattern; suggest single-state `@Published` or closure-based |
| 3+ async sources updating at different rates | `closure` | `⚠️` — suggest Combine (`CombineLatest`) |
| `@Observable` with deployment target below iOS 17 | `@Observable` | `🚫` — incompatible; use `ObservableObject` instead |
| Multiple objects observing the same ViewModel | `closure` | `⚠️` — closures support one subscriber; suggest `@Published` or Combine |
| Closure-based in SwiftUI context | `closure` | `ℹ️` — SwiftUI works better with `@Observable` (iOS 17+), or `ObservableObject` + `@Published` below that |
