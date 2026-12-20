# 12. Memory Management & `self`, 13. Concurrency

> §12.2 (`[weak self]` in every escaping closure) is one of the costliest rules to skip: retain cycles can go unnoticed for months. Pair it with §12.3 (non-escaping closures need none) so it isn't applied reflexively.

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

Drop `self.` whenever the compiler accepts it. Required:
- Disambiguating an initializer parameter from a property: `self.name = name`.
- In pre-Swift-5.7 code after `guard let self = self`. From Swift 5.7, `guard let self` makes `self` non-optional and `self.` is **not** required for later member access.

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

Use it in every escaping closure: network completions, dispatch blocks, animation callbacks, notification observers and viewmodel bindings. The capture must be weak even when it "feels obviously safe": lifetime assumptions rot as the surrounding code changes.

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

**Combine `[weak self]` with another guard into one statement.** Use optional chaining (`self?.`) in the `else` block for fallback work; it is a no-op if `self` is nil.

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

A **non-escaping** closure cannot outlive the call, so it can't form a retain cycle. The synchronous `Sequence` operators (`map`, `filter`, `forEach`, `compactMap`) take non-escaping closures, so capturing `self` in them is safe.

What matters is whether the closure escapes, not the method name. `@escaping` parameters, stored closures, `Task { }` and Combine operators (`sink`, `handleEvents`) **do** escape and still require `[weak self]`. When unsure, check for `@escaping` on the API.

## 12.4 Prefer `weak` over `unowned`

`unowned` traps if `self` has been deallocated; `weak self` + `guard let self` is safer and the compiler can prove it correct.

`unowned` is acceptable only when the captured object's lifetime is provably longer than the closure's.

## 12.5 Lazy value initializers don't create cycles

A `lazy var` that computes and stores a **value** (`lazy var formatter = makeFormatter()`) runs its initializer once and discards the closure, so referencing `self` is safe and `[weak self]` would only make `self` optional.

The exception is a lazy property that **stores a closure** capturing `self`: the property retains it, forming a permanent cycle like any stored escaping closure (§12.2):

```swift
// ❌ — the stored closure captures self strongly: retain cycle
lazy var onTap: () -> Void = { self.handleTap() }
```

---

# 13. Concurrency

This section is deliberately narrow: it covers the most common mistakes when adding `async/await` to a UIKit codebase. Deeper topics (actor design, `Sendable` conformance migration, the full Swift 6 strict-concurrency mode) belong in a dedicated guide; these heuristics are the ones that come up daily in component code.

**Before applying Swift-6-specific guidance** (§13.2's type-level `@MainActor` rationale, the "compiler proves stored properties safe to mutate" claim, any `Sendable` recommendation): read `Swift version` from the project-context report (auto-discovered from `Package.swift` / `*.pbxproj` / `.swift-version`). The async/await + `@MainActor` basics (§13.1, §13.3) work from Swift 5.5+ everywhere; the strict-concurrency phrasing in §13.2 matters only once the project is on Swift 6 with strict-concurrency mode enabled.

## 13.1 `@MainActor` for UI-touching methods

Mark methods that update UIKit state from async contexts with `@MainActor`; the compiler then forces callers onto the main thread, eliminating "background-thread UI update" crashes.

```swift
@MainActor
private func applySnapshot(_ items: [Item]) {
    dataSource.apply(snapshot, animatingDifferences: true)
}
```

## 13.2 Prefer `@MainActor` on the type for ViewModels

For ViewModels, view controllers, and coordinators whose every method touches UI state, annotate the **type**, not each method: it propagates to all members, preventing the "forgot to annotate one new method" bug.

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

This applies to types you own whose members all touch UI state. For a type conforming to a protocol with `nonisolated` requirements (an `AppIntent`'s `perform()`, for example), don't isolate the type; annotate only the method that needs the main actor (`@MainActor func perform() async throws -> some IntentResult`).

Under Swift 6 strict concurrency, type-level `@MainActor` also lets the compiler prove stored properties of reference types safe to mutate without `Sendable` annotation on the value types they hold.

## 13.3 Hop to the main actor explicitly for UI updates

**From an `async` function**, await the hop so it stays in order with the rest of the function: call a `@MainActor` method (§13.1), or wrap the work in `await MainActor.run { ... }`.

```swift
// ✅ — inside an async, non-isolated function
let items = await service.fetchItems()
await applySnapshot(items)        // applySnapshot is @MainActor
```

**From a synchronous, non-isolated context** (e.g., a delegate callback that's *not* main-isolated) you can't `await`: launch a `Task { @MainActor in ... }` instead of `DispatchQueue.main.async`. The `Task` escapes, so it takes `[weak self]` (§12.2).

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

`Task { }` is *unstructured*: it isn't cancelled when the caller is, nothing awaits it, and it inherits priority and task-local values from its creator. Don't use it from an `async` function just to reach the main actor: that loses ordering with the code after it.
