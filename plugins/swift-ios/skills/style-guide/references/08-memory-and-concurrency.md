# 12. Memory Management & `self`, 13. Concurrency

> §12.2 (`[weak self]` always required in escaping closures) is one of the highest-cost rules to skip — retain cycles can survive months in a codebase before being noticed. Pair with §12.3 (non-escaping closures don't need `[weak self]`) so the rule doesn't become reflexive everywhere.

# 12. Memory Management & `self`

## Contents

- 12.1 Omit `self` except where required
- 12.2 `[weak self]` in every escaping closure
- 12.3 Non-escaping closures don't need `[weak self]`
- 12.4 Prefer `weak` over `unowned`
- 12.5 Lazy value initializers don't create cycles
- 13.1 `@MainActor` for UI-touching methods
- 13.2 Prefer `@MainActor` on the type for ViewModels
- 13.3 Hop to the main actor explicitly for UI updates

## 12.1 Omit `self` except where required

Drop `self.` whenever the compiler accepts it. Required cases:
- Disambiguating an initializer parameter from a property: `self.name = name`.
- After `guard let self = self` in pre-Swift-5.7 code; after Swift 5.7's `guard let self`, the unwrapped `self` is non-optional and `self.` is **not** required for subsequent member access.

```swift
// ✅ — omit when not needed
final class Counter {
    var count = 0
    func increment() { count += 1 }
}

// ✅ — required for disambiguation
init(name: String) { self.name = name }

// ✅ — Swift 5.7+: `self` is unwrapped after the guard, no `self.` needed
viewModel.onUpdate = { [weak self] in
    guard let self else { return }
    tableView.reloadData()
}

// ❌ — unnecessary `self.` after guard let self
viewModel.onUpdate = { [weak self] in
    guard let self else { return }
    self.tableView.reloadData()
}
```

## 12.2 `[weak self]` in every escaping closure

Use `[weak self]` in every escaping closure: network completions, dispatch blocks, animation callbacks, notification observers, viewmodel bindings. The capture must be weak even when it "feels obviously safe" — lifetime assumptions rot as the code around the closure changes.

```swift
// ✅
viewModel.onUpdate = { [weak self] in
    guard let self else { return }
    tableView.reloadData()
}

// ❌
viewModel.onUpdate = {
    self.tableView.reloadData()
}
```

**Combine `[weak self]` with another guard into one statement.** Use optional chaining (`self?.`) in the `else` block for any fallback work — it's a safe no-op if `self` is nil.

```swift
// ✅
viewModel.fetchData { [weak self] result in
    guard let self, let data = result else {
        self?.handleFallback()
        return
    }
    render(data)
}

// ❌
viewModel.fetchData { [weak self] result in
    guard let self else { return }
    guard let data = result else {
        handleFallback()
        return
    }
    render(data)
}
```

## 12.3 Non-escaping closures don't need `[weak self]`

A closure the compiler types as **non-escaping** cannot outlive the call, so it can't form a retain cycle — no `[weak self]` needed. The synchronous `Sequence` operators (`map`, `filter`, `forEach`, `compactMap`) take non-escaping closures, so capturing `self` inside them is safe.

The signal is the closure's escaping-ness, not the method name: `@escaping` parameters, stored closures, `Task { }`, and Combine operators (`sink`, `handleEvents`) **do** escape and still require `[weak self]`. When unsure, check whether the API marks the closure `@escaping`.

## 12.4 Prefer `weak` over `unowned`

`unowned` traps if `self` has been deallocated. Prefer `weak self` + `guard let self` — it's safer and the compiler can prove correctness.

`unowned` is acceptable only when the captured object's lifetime is provably longer than the closure's.

## 12.5 Lazy value initializers don't create cycles

A `lazy var` that computes and stores a **value** (`lazy var formatter = makeFormatter()`) runs its initializer once and discards the closure, so referencing `self` inside it is safe — no `[weak self]` needed (it would only make `self` optional for no benefit).

The exception is a lazy property that **stores a closure** capturing `self` — the property retains the closure, forming a permanent cycle, exactly like any stored escaping closure (§12.2):

```swift
// ❌ — the stored closure captures self strongly: retain cycle
lazy var onTap: () -> Void = { self.handleTap() }
```

---

# 13. Concurrency

This section is intentionally narrow — just enough to prevent the most common mistakes when sprinkling `async/await` into a UIKit codebase. Deeper topics (actor design, `Sendable` conformance migration, the full Swift 6 strict-concurrency mode) belong in a dedicated guide; the heuristics below are the ones that come up daily in component code.

**Before applying Swift-6-specific guidance** (the type-level `@MainActor` rationale in §13.2, the "compiler proves stored properties safe to mutate" claim, any `Sendable`-related recommendation): read `Swift version` from `swift-ios:project-context`. It's auto-discovered from `Package.swift` / `*.pbxproj` / `.swift-version`. The async/await + `@MainActor` basics (§13.1, §13.3) work from Swift 5.5+ and apply across the board; the strict-concurrency-specific phrasing in §13.2 only matters once the project is actually on Swift 6 with strict-concurrency mode enabled.

## 13.1 `@MainActor` for UI-touching methods

Mark methods that update UIKit state from async contexts with `@MainActor`. The compiler enforces that callers hop to the main thread, eliminating "background-thread UI update" crashes.

```swift
@MainActor
private func applySnapshot(_ items: [Item]) {
    dataSource.apply(snapshot, animatingDifferences: true)
}
```

## 13.2 Prefer `@MainActor` on the type for ViewModels

For ViewModels, view controllers, and coordinators whose every method touches UI state, annotate the **type**, not each method. The annotation propagates to all members and prevents the "forgot to annotate one new method" class of bug.

```swift
// ✅ — every member is main-isolated; no per-method noise
@MainActor
final class <PREFIX>SearchViewModel {
    var results: [Listing] = []

    func search(query: String) async {
        results = await searchService.find(query)
    }
}

// ❌ — per-method annotation; a new method without `@MainActor` silently escapes
final class <PREFIX>SearchViewModel {
    @MainActor var results: [Listing] = []
    @MainActor func search(query: String) async { ... }
}
```

This applies to types you own whose members all touch UI state. When a type conforms to a protocol whose requirements are `nonisolated` — an `AppIntent`'s `perform()`, for example — don't isolate the type; annotate the one method that needs the main actor (`@MainActor func perform() async throws -> some IntentResult`).

Under Swift 6 strict concurrency, type-level `@MainActor` is also what lets the compiler prove that stored properties of reference types are safe to mutate without `Sendable` annotation on the value types they hold.

## 13.3 Hop to the main actor explicitly for UI updates

How you hop depends on whether the caller is already `async`.

**From an `async` function**, await the hop so it stays in order with the rest of the function: call a `@MainActor` method (§13.1), or wrap the work in `await MainActor.run { ... }`.

```swift
// ✅ — inside an async, non-isolated function
let items = await service.fetchItems()
await applySnapshot(items)        // applySnapshot is @MainActor
```

**From a synchronous, non-isolated context** (e.g., a delegate callback that's *not* main-isolated), you can't `await`, so launch a `Task { @MainActor in ... }` rather than dispatching via `DispatchQueue.main.async`. The `Task` escapes, so it takes `[weak self]` like any escaping closure (§12.2).

```swift
// ✅
Task { @MainActor [weak self] in
    guard let self else { return }
    label.text = "Done"
}

// ❌ — pre-async/await idiom; no actor isolation the compiler can check
DispatchQueue.main.async {
    self.label.text = "Done"
}
```

`Task { }` is *unstructured*: it isn't cancelled when the caller is, and nothing awaits it. It does inherit priority and task-local values from the context that creates it. Don't use it from an `async` function just to reach the main actor — that loses ordering with the code after it.
