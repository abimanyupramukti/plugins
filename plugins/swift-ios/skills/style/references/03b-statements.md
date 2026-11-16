# 4. Formatting — Statements

> Continuation of `03a-whitespace-and-declarations.md` covering collection literals, control-flow statements (switch, guard, enum cases), empty bodies and closures. Literals and attributes (§4.18–4.21) continue in `03c-literals-and-attributes.md`.

## Contents

- 4.11 Multi-line collection literals
- 4.12 Switch statements
- 4.13 Enum cases
- 4.14 Multi-line `guard` / `if let`
- 4.15 Empty method bodies — single line
- 4.16 Closure expressions — let the compiler infer
- 4.17 Trailing closures

## 4.11 Multi-line collection literals

When an array or dictionary literal exceeds the line length, break with each element on its own line. **Trailing comma required** on the last element — this produces cleaner diffs when elements are added or reordered.

```swift
// ✅
let configurationKeys = [
    "bufferSize",
    "compression",
    "encoding",
]

let translations: [String: String] = [
    "en": "Hello",
    "es": "Hola",
    "fr": "Bonjour",
]
```

## 4.12 Switch statements

`case` is at the same indent as `switch`. Body indents +4. **Hybrid body style:** put the body on the same line as the `case` when it's a single trivial expression; break to the next line when the body is multi-statement or non-trivial.

```swift
// ✅ — trivial bodies on the same line
switch state {
case .loading: showSpinner()
case .success(let data): render(data)
case .failure(let error): showError(error)
}

// ✅ — non-trivial bodies break to next line
switch event {
case .tap(let location):
    let cell = cellForLocation(location)
    delegate?.didSelect(cell)
case .longPress:
    presentContextMenu()
case .swipe:
    dismiss()
}

// ❌ — mixing styles within one switch when bodies are similarly trivial
switch state {
case .loading: showSpinner()
case .success(let data):
    render(data)
case .failure(let error):
    showError(error)
}
```

**Combine cases that share a body** into a comma-delimited list or a range, rather than using `fallthrough`:

```swift
// ✅
switch value {
case 1: print("one")
case 2...4: print("two to four")
case 5, 7: print("five or seven")
default: break
}
```

`fallthrough` is permitted only when a case does additional work *before* falling through. A `case` containing only `fallthrough` is forbidden.

## 4.13 Enum cases

- One `case` per line in general.
- Comma-delimited form (`case a, b, c`) allowed only when: no associated values, no raw values, and all cases fit on one line.
- When a case has no associated values, never write empty parentheses (`case foo`, not `case foo()`).
- When all cases must be `indirect`, mark the `enum` itself `indirect` and omit the keyword on cases.

```swift
// ✅ — separate lines when a case has an associated value
public enum Token {
    case comma
    case semicolon
    case identifier(String)
}

// ✅ — comma-delimited when trivial
public enum Direction {
    case north, south, east, west
}

// ✅ — type-level indirect
public indirect enum BinaryTree<Element> {
    case node(left: BinaryTree, right: BinaryTree)
    case leaf(Element)
}
```

## 4.14 Multi-line `guard` / `if let`

When a guard or if-let has multiple bindings that don't fit on one line, **column-align** each subsequent binding with the first. The first binding sits on the same line as `guard`/`if`; subsequent bindings indent to the column right after the keyword (column 7 for `guard `, column 4 for `if `).

`else` goes on its own line, aligned with the keyword. For `if`, the opening brace sits on the same line as the last binding when it fits; otherwise on its own line aligned with the keyword.

```swift
// ✅ guard — column-aligned to position after `guard ` (column 7)
guard let user = user,
      let session = user.session,
      session.isValid
else {
    return
}

// ✅ if let — column-aligned to position after `if ` (column 4)
if let user = user,
   let session = user.session,
   session.isValid {
    proceed(with: session)
}

// Single condition — keep on one line
guard let user = user else { return }
```

This style is a **scoped exception** to §4.8's "no horizontal alignment" rule — it applies only to control-flow continuations, not declarations.

**Tooling note.** Automated formatters do not enforce column-aligned continuations. `swift-format`'s `lineBreakBeforeEachArgument` produces a different output (each binding on its own line at consistent indent), and SwiftLint can warn on indentation but won't enforce the column-after-keyword position. Maintain this style via code review. When refactoring `guard` ↔ `if let` (or vice versa), expect to re-indent every continuation line because the alignment column shifts (column 7 for `guard `, column 4 for `if `).

## 4.15 Empty method bodies — single line

```swift
// ✅
func tableView(
    _ tableView: UITableView,
    didEndDisplaying cell: UITableViewCell,
    forRowAt indexPath: IndexPath
) {}

// ❌
func tableView(
    _ tableView: UITableView,
    didEndDisplaying cell: UITableViewCell,
    forRowAt indexPath: IndexPath
) {

}
```

## 4.16 Closure expressions — let the compiler infer

Omit parameter types and parens when inferable. Use implicit return for single-expression closures.

```swift
// ✅ — inferred parameter, implicit return
let doubler: (Int) -> Int = { value in value * 2 }
let names = tags.map { $0.uppercased() }
users.sorted { $0.lastLogin > $1.lastLogin }

// ✅ — multi-statement closure: explicit return is fine, no redundant types
numbers.map { value in
    let adjusted = value + offset
    return adjusted * 2
}

// ❌ — redundant parameter type, parens, and explicit return
let doubler: (Int) -> Int = { (value: Int) -> Int in
    return value * 2
}
let names = tags.map({ (tag: String) -> String in
    return tag.uppercased()
})
```

**Consistent return in multi-branch closures:** within a single closure body that contains a `switch` or `if/else`, either *every* branch uses implicit return or *every* branch uses explicit return. Don't mix.

```swift
// ✅ — all implicit
let available = LeadTab.allCases.filter { tab in
    switch tab {
    case .nlp: viewModel.isNLPAvailable(nlp: data.nlp)
    case .homeValue: viewModel.isHomeValueAvailable(homeValue: data.homeValue)
    case .ppc: viewModel.isPPCAvailable(ppc: data.ppc)
    }
}

// ❌ — mixed
let available = LeadTab.allCases.filter { tab in
    switch tab {
    case .nlp: return viewModel.isNLPAvailable(nlp: data.nlp)
    case .homeValue: viewModel.isHomeValueAvailable(homeValue: data.homeValue)
    case .ppc: viewModel.isPPCAvailable(ppc: data.ppc)
    }
}
```

## 4.17 Trailing closures

For a function with **one closure as its final argument**, always use trailing-closure syntax.

For a function with **multiple closure arguments**, use Swift 5.3+ **multiple-trailing-closure syntax**: the first closure trails unlabeled, subsequent closures trail with their labels.

When a function called with a trailing closure takes no other arguments, **omit the empty parens**.

```swift
// ✅ — single trailing closure, no parens
let squares = [1, 2, 3].map { $0 * $0 }

// ✅ — single trailing closure with other args
Timer.scheduledTimer(timeInterval: 30, repeats: false) { timer in
    print("Timer done!")
}

// ✅ — multiple-trailing-closure syntax (Swift 5.3+)
UIView.animate(withDuration: 0.3) {
    view.alpha = 0
} completion: { _ in
    view.removeFromSuperview()
}

URLSession.shared.dataTask(with: url) { data, _, error in
    handle(data, error)
}

// ✅ — when the trailing-closure body would parse as control-flow, label inside parens
if let firstActive = list.first(where: { $0.isActive }) {
    process(firstActive)
}
```

**Don't overload functions only by trailing closure label** — it makes call sites ambiguous about which overload is being invoked.
