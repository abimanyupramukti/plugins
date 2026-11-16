# View Communication Patterns

Four patterns for events flowing from a component to its caller. Read this when the project convention conflicts with the component's use case, or when choosing a pattern for the first time.

---

## Contents

- The Four Patterns
- Decision Variables
- Optional Handling Comparison
- Conflict Detection Signals

## The Four Patterns

### 1. Multiple optional closures

```swift
final class <PREFIX>CardView: UIView {
    var onSelect: (() -> Void)?
    var onDismiss: (() -> Void)?
    var onShare: ((URL) -> Void)?
}

// Caller — sets only what it needs:
card.onSelect = { [weak self] in self?.handleSelect() }
// onDismiss and onShare remain nil — caller doesn't care
```

**Fits when:**
- Events are genuinely independent (no logical grouping)
- Callers consistently use a *subset* — different callers use different combinations
- Each event has a distinct, possibly different, signature
- You want the caller to compose with existing stored methods easily (`card.onSelect = viewModel.handleSelect`)

**Breaks down when:**
- A new event is added — existing callers silently miss it (no compiler warning)
- Callers are *expected* to handle all events — nil means "forgot", not "intentional"
- Multiple callers share the same event shape — each must store its own closure set

---

### 2. Single closure + enum (enum-closure)

```swift
enum CardEvent {
    case select
    case dismiss
    case share(url: URL)
    case report(reason: String)
}

final class <PREFIX>CardView: UIView {
    var onEvent: ((CardEvent) -> Void)?
}

// Caller — switch enforces acknowledgment:
card.onEvent = { [weak self] event in
    switch event {
    case .select:           self?.handleSelect()
    case .dismiss:          break               // explicit: intentionally ignored
    case .share(let url):   self?.open(url)
    case .report:           break               // explicit: not relevant here
    }
}
```

**Fits when:**
- Events form a logical group (all belong to the same component's event space)
- Events carry **varying associated values** — each case has a different payload type
- You want callers to **explicitly acknowledge** all cases (even ignored ones via `break`)
- Exhaustive handling as a compile-time guarantee matters — no `default:` means new cases break the build

**Breaks down when:**
- Callers use a genuinely small subset and the `switch` boilerplate outweighs the benefit
- Events are truly independent with no natural grouping

**Note on `default:`**: adding `default: break` to the switch trades exhaustiveness for convenience — new cases added later won't produce a build error. Use sparingly and intentionally.

---

### 3. Combine publisher (`AnyPublisher<Event, Never>`)

```swift
final class <PREFIX>CardView: UIView {
    private let _events = PassthroughSubject<CardEvent, Never>()
    var events: AnyPublisher<CardEvent, Never> { _events.eraseToAnyPublisher() }

    private func handleTap() {
        _events.send(.select)
    }
}

// Caller — with transformation:
card.events
    .filter { if case .select = $0 { true } else { false } }
    .debounce(for: .milliseconds(300), scheduler: RunLoop.main)
    .sink { [weak self] _ in self?.handleSelect() }
    .store(in: &cancellables)
```

`eraseToAnyPublisher()` hides the `PassthroughSubject`, preventing callers from calling `send()` directly.

**Fits when:**
- **Multiple subscribers** need the same event stream (coordinator + analytics + sibling view)
- **Operator transformation** is needed at the call site (debounce, throttle, filter, merge with other streams)
- Events need to **compose with data streams** — `Publishers.CombineLatest(card.events, viewModel.$state)`
- Project is already Combine-heavy and consistency matters

**Breaks down when:**
- Single subscriber, no transformation — the cancellable overhead isn't worth it
- Team is not comfortable with Combine — the cognitive cost is real
- Timing sensitivity: `PassthroughSubject` delivers only to *current* subscribers; a late subscriber misses earlier events

**Async/await alternative (`AsyncStream`):** in projects already using structured concurrency, expose `AsyncStream<CardEvent>` instead of a publisher. The caller iterates with `for await event in card.events { ... }` inside a `Task { @MainActor in ... }` — no `cancellables` set, cancellation is structural (cancelling the `Task` cancels the iteration), and there's no Combine dependency. Trade-off: `AsyncStream` is single-consumer by default — if multiple subscribers need the same stream, stay with Combine or wrap in a broadcasting helper.

---

### 4. Delegate protocol

```swift
protocol <PREFIX>CardViewDelegate: AnyObject {
    func cardViewDidSelect(_ cardView: <PREFIX>CardView)
    func cardViewDidDismiss(_ cardView: <PREFIX>CardView)
    func cardView(_ cardView: <PREFIX>CardView, didShare url: URL)
    // Optional method with default impl:
}

final class <PREFIX>CardView: UIView {
    weak var delegate: <PREFIX>CardViewDelegate?
}

// Caller:
card.delegate = self  // one assignment; conformance checked at compile time
```

**Fits when:**
- **Multiple conformers** share the same event shape — coordinator, view controller, test double all conform to one protocol
- **Bidirectional** — delegate returns data to the component (`func cardView(_:shouldShow:) -> Bool`)
- **Conformance as a contract** — required protocol methods mean callers cannot skip an event without a build error
- The component passes itself as a parameter (gives delegate access to component state)

**Breaks down when:**
- Only one caller, simple events — conformance overhead is boilerplate with no payoff
- Events have complex associated values — method signatures become inconsistent

---

## Decision Variables

Not thresholds — evaluate these, not the count of callbacks:

| Variable | Points toward |
|---|---|
| Caller uses a *subset* of events | Multiple closures |
| Events have *varying payloads* | Enum-closure or delegate |
| *Explicit acknowledgment* of all cases matters | Enum-closure or delegate |
| *Multiple subscribers* or Combine transforms | Combine publisher |
| *Bidirectional* — delegate returns data | Delegate |
| *Multiple conformers* share event shape | Delegate |
| Single subscriber, no transforms, simple events | Closure or enum-closure |

---

## Optional Handling Comparison

| Pattern | Ignoring an event looks like | New event added — caller impact |
|---|---|---|
| Multiple closures | Leave the property `nil` — implicit, could mean "forgot" | Silent miss — no warning |
| Enum-closure | `case .new: break` — explicit acknowledgment | Build error if no `default:` |
| Combine | `.filter { ... }` or `sink { }` with no action | No warning (publisher is open) |
| Delegate | Empty method body or default impl — looks like an accident | Build error (required methods) |

---

## Conflict Detection Signals

Raise a conflict when:

| Signal | Convention | Raise |
|---|---|---|
| 5+ closures where all are expected to be set | `closure` | `⚠️` — suggest enum-closure or delegate |
| 1 optional event | `delegate` | `ℹ️` — suggest closure |
| Multiple callers need the same events | `closure` | `⚠️` — suggest Combine or delegate |
| Events carry varying payloads (different types) | `closure` | `ℹ️` — suggest enum-closure |
| Single subscriber, no transforms | `combine` | `ℹ️` — suggest closure |
| Bidirectional (component needs return value from caller) | `closure` or `combine` | `⚠️` — suggest delegate |
