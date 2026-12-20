# 4. Formatting — Statements

> Continues `03a-whitespace-and-declarations.md`: collection literals, control flow (switch, guard, enum cases), empty bodies and closures. Literals and attributes (§4.18–4.21) are in `03c-literals-and-attributes.md`.

## Contents

- 4.11 Multi-line collection literals
- 4.12 Switch statements
- 4.13 Enum cases
- 4.14 Multi-line `guard` / `if let`
- 4.15 Empty method bodies — single line
- 4.16 Closure expressions — let the compiler infer
- 4.17 Trailing closures

## 4.11 Multi-line collection literals

When an array or dictionary literal exceeds the line length, put each element on its own line, with a **trailing comma required** on the last for cleaner diffs when elements are added or reordered.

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

`case` aligns with `switch`; the body indents +4. **Hybrid body style:** a single trivial expression stays on the `case` line; a multi-statement or non-trivial body goes on the next.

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

**Combine cases that share a body** into a comma-separated list or range, not `fallthrough`:

```swift
// ✅
switch value {
case 1: print("one")
case 2...4: print("two to four")
case 5, 7: print("five or seven")
default: break
}
```

`fallthrough` is permitted only when a case does additional work *before* falling through; a `case` with only `fallthrough` is forbidden.

## 4.13 Enum cases

- One `case` per line in general.
- Comma-separated form (`case a, b, c`) only with no associated or raw values and all cases on one line.
- Never write empty parentheses for a case without associated values (`case foo`, not `case foo()`).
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

When a guard or if-let has multiple bindings that don't fit on one line, **column-align** later bindings with the first, which sits on the `guard`/`if` line; the rest indent to the column after the keyword (column 7 for `guard `, column 4 for `if `).

`else` goes on its own line, aligned with the keyword. For `if`, the opening brace sits on the last binding's line when it fits, otherwise on its own line aligned with the keyword.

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

A **scoped exception** to §4.8's "no horizontal alignment" rule: control-flow continuations only, not declarations.

**Tooling note.** No formatter enforces column-aligned continuations: `swift-format`'s `lineBreakBeforeEachArgument` puts each binding on its own line at a consistent indent, and SwiftLint can warn on indentation but not on the column after the keyword. Enforce this style in code review. When converting `guard` ↔ `if let`, re-indent every continuation line, as the alignment column shifts.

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

Omit inferable parameter types and parentheses; use implicit return for single-expression closures.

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

**Consistent return in multi-branch closures:** in a body with a `switch` or `if/else`, *every* branch uses implicit return or *every* branch uses explicit return; never mix.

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

- **One closure as the final argument:** always use trailing-closure syntax.
- **Multiple closure arguments:** use Swift 5.3+ **multiple trailing closure syntax**: the first closure trails unlabeled, the rest labeled.
- **No other arguments:** **omit the empty parentheses**.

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

**Don't overload functions only by trailing closure label**; call sites become ambiguous.
