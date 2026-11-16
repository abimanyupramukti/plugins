# 11. Control Flow

> The **golden path** principle (§11.1) shapes how Swift code reads at every level. Pair with §11.3 (`defer` for cleanup) — together they're the strongest tools for preventing resource leaks on early-return paths.

## Contents

- 11.1 Golden path — guard for failure conditions
- 11.2 `guard` else — exit-focused, no business logic
- 11.3 `defer` for cleanup that must run on early exit
- 11.4 Switch — exhaust cases, avoid `default`
- 11.5 Ternary — only for one simple condition
- 11.6 Prefer `for-in` over C-style `while`
- 11.7 `for-where` for filter-then-iterate
- 11.8 Combine cases over `fallthrough`-only cases

## 11.1 Golden path — guard for failure conditions

Keep the success path at the lowest indentation. Use `guard` to exit early on failure rather than nesting `if`.

```swift
// ✅
func login(user: User?) {
    guard let user = user else { return }
    guard user.isActive else { return }
    // success path here, flush left
}

// ❌
func login(user: User?) {
    if let user = user {
        if user.isActive {
            // buried
        }
    }
}
```

## 11.2 `guard` else — exit-focused, no business logic

The `else` of a guard must exit — `return`, `throw`, `break`, `continue`, or `fatalError()` — optionally preceded by a single diagnostic line (a `log`/metrics call). If the failure path needs real work (fallback UI, multi-step cleanup), call a helper that does it.

```swift
// ✅
guard let context = context else {
    log.error("missing context")
    return
}

guard let user = user else { return }

// ❌
guard let user = user else {
    presentError()
    log.error(...)
    metrics.record(...)
    cleanUp()
    return
}
```

## 11.3 `defer` for cleanup that must run on early exit

Acquiring a resource before a `guard` that can return early leaks the resource on failure. Use `defer` to guarantee cleanup runs on every exit path.

```swift
// ✅
func fetchProducts() {
    lock.lock()
    defer { lock.unlock() }

    guard let url = buildURL() else { return }   // lock released by defer
    // ... work ...
}                                                 // lock released by defer

// ❌
func fetchProducts() {
    lock.lock()
    guard let url = buildURL() else { return }   // LEAK
    // ...
    lock.unlock()                                 // unreachable on guard-failure
}
```

## 11.4 Switch — exhaust cases, avoid `default`

When the input is an enum, enumerate every case explicitly. An exhaustive switch will fail to compile when a new case is added — that's the feature.

```swift
// ✅
switch state {
case .loading: showSpinner()
case .success(let data): render(data)
case .failure(let error): showError(error)
}

// ❌ — silently absorbs new cases
switch state {
case .loading: showSpinner()
default: handleOther()
}
```

`default` is appropriate when the input domain is not enumerable (`Int`, `String`) or when many cases share a single fallback.

## 11.5 Ternary — only for one simple condition

Best use case: assigning a value based on a single boolean.

```swift
// ✅
let value = condition ? a : b

// ❌
let value = condition1 ? (condition2 ? a : b) : c
```

If the logic gets more complex than that, switch to `if/else`.

## 11.6 Prefer `for-in` over C-style `while`

```swift
// ✅
for (index, person) in attendeeList.enumerated() { ... }
for index in stride(from: 0, to: items.count, by: 2) { ... }
for index in (0...3).reversed() { ... }
```

## 11.7 `for-where` for filter-then-iterate

When the entire body of a `for` loop is one `if` test on the element, lift the test into a `where` clause.

```swift
// ✅
for item in collection where item.hasProperty {
    process(item)
}

// ❌
for item in collection {
    if item.hasProperty {
        process(item)
    }
}
```

## 11.8 Combine cases over `fallthrough`-only cases

A `case` containing only `fallthrough` is forbidden — combine with the next case via comma or range. `fallthrough` is permitted only when a case does work *before* falling through.
